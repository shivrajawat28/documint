from fastapi import APIRouter, Depends, HTTPException

from backend.database.db import apply_document_ai_auto_fix
from backend.models.document import AiAutoFixRequest, AiAutoFixResponse, AiChatRequest, AiChatResponse
from backend.services.ai_service import auto_fix_extracted_data, generate_ai_insights, generate_chat_messages
from backend.services.rag_service import build_retrieval_query, format_context_for_prompt, retrieve_context
from backend.services.template_service import build_field_mapping, get_required_fields, get_template_for_generation
from backend.services.validation import validate_extracted_data
from backend.services.workflow_service import load_document_for_actor
from backend.utils.auth_utils import get_current_user
from backend.utils.response import success_response

router = APIRouter(prefix="/ai", tags=["AI"])


@router.post("/chat", response_model=dict)
def chat_with_document(
    request: AiChatRequest,
    current_user: dict = Depends(get_current_user),
) -> dict:
    document = load_document_for_actor(request.doc_id, current_user) if request.doc_id else None
    if request.doc_id and not document:
        raise HTTPException(status_code=404, detail="Document not found.")

    extracted_data = request.extracted_data or (document.get("extracted_data", {}) if document else {})
    document_type = request.document_type or (document.get("document_type") if document else None)
    sector_key = request.sector_key or (document.get("sector_key") if document else None)
    raw_text = document.get("raw_text", "") if document else ""
    rag_context = _resolve_rag_context(
        extracted_data=extracted_data,
        document_type=document_type,
        sector_key=sector_key,
        raw_text=raw_text,
        document=document,
    )
    messages = generate_chat_messages(
        extracted_data=extracted_data,
        validation_errors=request.validation_errors,
        document_type=document_type,
        sector_key=sector_key,
        user_query=request.user_query,
        rag_context=rag_context,
        raw_text=raw_text,
    )
    return success_response(
        data=AiChatResponse(messages=messages).model_dump(),
        message="Chat messages generated.",
    )


@router.post("/auto-fix", response_model=dict)
def auto_fix_document(
    request: AiAutoFixRequest,
    current_user: dict = Depends(get_current_user),
) -> dict:
    document = load_document_for_actor(request.doc_id, current_user) if request.doc_id else None
    if request.doc_id and not document:
        raise HTTPException(status_code=404, detail="Document not found.")

    extracted_data = request.extracted_data or (document.get("extracted_data", {}) if document else {})
    document_type = request.document_type or (document.get("document_type") if document else None)
    sector_key = request.sector_key or (document.get("sector_key") if document else None)
    raw_text = document.get("raw_text", "") if document else ""
    rag_context = _resolve_rag_context(
        extracted_data=extracted_data,
        document_type=document_type,
        sector_key=sector_key,
        raw_text=raw_text,
        document=document,
    )

    fixed_data, changes, applied_fields = auto_fix_extracted_data(
        extracted_data=extracted_data,
        errors=request.errors,
        document_type=document_type,
        sector_key=sector_key,
        rag_context=rag_context,
        raw_text=raw_text,
    )
    placeholders = _resolve_placeholders(document, document_type, sector_key)
    field_mapping = build_field_mapping(fixed_data, placeholders)
    validation = validate_extracted_data(
        extracted_data=fixed_data,
        raw_text=raw_text,
        document_type=document_type,
        sector_key=sector_key,
        required_fields=get_required_fields(
            document_type=document_type,
            template_id=document.get("template_id") if document else None,
            sector_key=sector_key,
        ),
        field_mapping=field_mapping,
        rag_context=rag_context,
    )
    insights = generate_ai_insights(
        raw_text=raw_text,
        extracted_data=fixed_data,
        document_type=document_type,
        sector_key=sector_key,
        validation=validation,
        context=rag_context,
    )

    if document and not document.get("generated_path"):
        persisted_document = apply_document_ai_auto_fix(
            document_id=document["id"],
            extracted_data=fixed_data,
            insights=insights,
            validation=validation,
            field_mapping=field_mapping,
            changes=changes,
            changed_by=current_user["id"],
            actor_role=current_user["role"],
        )
        if persisted_document:
            fixed_data = persisted_document.get("extracted_data", fixed_data)
            validation = persisted_document.get("validation", validation)
            insights = persisted_document.get("insights", insights)
            field_mapping = persisted_document.get("field_mapping", field_mapping)

    return success_response(
        data=AiAutoFixResponse(
            fixed_data=fixed_data,
            changes=changes,
            applied_fields=applied_fields,
            validation=validation,
            insights=insights,
            field_mapping=field_mapping,
        ).model_dump(),
        message="Auto-fix applied successfully.",
    )


def _resolve_rag_context(
    extracted_data: dict,
    document_type: str | None,
    sector_key: str | None,
    raw_text: str,
    document: dict | None,
) -> str:
    existing_context = document.get("rag_context", []) if document else []
    if existing_context:
        return format_context_for_prompt(existing_context)

    retrieval_query = build_retrieval_query(
        raw_text=raw_text,
        extracted_data=extracted_data,
        document_type=document_type,
        sector_key=sector_key,
    )
    context_items = retrieve_context(
        query=retrieval_query,
        preferred_document_type=document_type,
        sector_key=sector_key,
        template_id=document.get("template_id") if document else None,
        top_k=4,
    )
    return format_context_for_prompt(context_items)


def _resolve_placeholders(document: dict | None, document_type: str | None, sector_key: str | None) -> list[str]:
    mapped_fields = list((document or {}).get("field_mapping", {}).get("mapped_fields", {}).keys())
    if mapped_fields:
        return mapped_fields

    template_id = document.get("template_id") if document else None
    if template_id or document_type:
        try:
            template = get_template_for_generation(
                document_type=document_type or "invoice",
                template_id=template_id,
                sector_key=sector_key,
            )
            return list(template.get("placeholders", []))
        except Exception:  # noqa: BLE001
            return []
    return []
