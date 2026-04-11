from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse

from backend.database.db import generate_tracking_id, update_document_generation
from backend.models.document import GenerateDocumentRequest
from backend.services.ai_service import generate_ai_insights, get_ai_mode, refine_generation_field_mapping
from backend.services.generator import generate_docx
from backend.services.rag_service import build_retrieval_query, format_context_for_prompt, retrieve_context, sync_vector_store
from backend.services.template_service import build_field_mapping, get_required_fields, get_template_for_generation
from backend.services.workflow_service import load_document_for_actor
from backend.services.validation import validate_extracted_data
from backend.utils.auth_utils import get_current_user
from backend.utils.domain import get_sector, infer_sector_from_document_type
from backend.utils.response import error_response, success_response


router = APIRouter(tags=["Generation"])


@router.post("/generate")
def generate_document(
    payload: GenerateDocumentRequest,
    current_user: dict = Depends(get_current_user),
) -> dict:
    document = load_document_for_actor(payload.doc_id, current_user)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")
    if document["processing_status"] != "completed":
        raise HTTPException(
            status_code=409,
            detail=f"Document processing is not complete yet. Current status: {document['processing_status']}.",
        )

    sector = get_sector(payload.sector_key) if payload.sector_key else get_sector(document.get("sector_key"))
    template = get_template_for_generation(
        payload.document_type,
        payload.template_id or document.get("template_id"),
        sector_key=sector["key"],
    )
    merged_data = {**document["extracted_data"], **payload.field_overrides}
    retrieval_query = build_retrieval_query(
        raw_text=document.get("raw_text", ""),
        extracted_data=merged_data,
        document_type=payload.document_type,
        sector_key=sector["key"],
        placeholders=template.get("placeholders", []),
    )
    context_items = retrieve_context(
        query=retrieval_query,
        preferred_document_type=payload.document_type,
        sector_key=sector["key"],
        template_id=template["id"],
        top_k=5,
    )
    rag_context = format_context_for_prompt(context_items)
    field_mapping = build_field_mapping(merged_data, template.get("placeholders", []))
    field_mapping = refine_generation_field_mapping(
        extracted_data=merged_data,
        field_mapping=field_mapping,
        placeholders=template.get("placeholders", []),
        document_type=payload.document_type,
        sector_key=sector["key"],
        context=rag_context,
    )
    validation = validate_extracted_data(
        extracted_data=merged_data,
        raw_text=document.get("raw_text", ""),
        document_type=payload.document_type,
        sector_key=sector["key"],
        required_fields=get_required_fields(payload.document_type, template["id"], sector_key=sector["key"]),
        field_mapping=field_mapping,
        rag_context=rag_context,
    )
    if validation["errors"] and not payload.force_generate and get_ai_mode() != "mock":
        return JSONResponse(
            status_code=400,
            content=error_response(
                message="Document generation blocked by validation errors.",
                errors=validation["errors"],
                data={"validation": validation, "field_mapping": field_mapping},
            ),
        )
    insights = generate_ai_insights(
        raw_text=document.get("raw_text", ""),
        extracted_data=merged_data,
        document_type=payload.document_type,
        sector_key=sector["key"],
        validation=validation,
        context=rag_context,
    )

    next_version = int(document["version"]) + 1
    next_tracking_id = document.get("tracking_id")
    if not next_tracking_id or document.get("sector_key") != sector["key"]:
        next_tracking_id = generate_tracking_id(sector["key"], sector["code"])
    generated_output = generate_docx(
        document_type=payload.document_type,
        document_id=payload.doc_id,
        version_number=next_version,
        template_id=template["id"],
        field_mapping=field_mapping,
    )
    updated_document = update_document_generation(
        document_id=payload.doc_id,
        document_type=payload.document_type,
        template_id=template["id"],
        sector_key=sector["key"],
        sector_label=sector["label"],
        tracking_id=next_tracking_id,
        assigned_mentor_id=document.get("assigned_mentor_id"),
        extracted_data=merged_data,
        insights=insights,
        validation=validation,
        field_mapping=field_mapping,
        generated_path=generated_output["generated_path"],
        generated_filename=generated_output["generated_filename"],
        version_number=next_version,
        created_by=current_user["id"],
        actor_role=current_user["role"],
    )
    sync_vector_store()
    return success_response(
        data={
            "doc_id": updated_document["id"],
            "tracking_id": updated_document["tracking_id"],
            "sector_key": updated_document["sector_key"],
            "sector_label": updated_document["sector_label"],
            "document_type": updated_document["document_type"],
            "template_id": updated_document["template_id"],
            "generated_filename": updated_document["generated_filename"],
            "generated_path": updated_document["generated_path"],
            "download_url": f"/download/{updated_document['id']}",
            "version": updated_document["version"],
            "insights": updated_document["insights"],
            "validation": updated_document["validation"],
            "field_mapping": updated_document["field_mapping"],
            "workflow": {
                "stage": updated_document["stage"],
                "status": updated_document["status"],
            },
        },
        message="Document generated successfully.",
    )
