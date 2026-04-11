from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse

from backend.database.db import (
    get_dashboard_summary,
    get_document_by_id,
    get_template_by_id,
    get_version_history,
    get_workflow_history,
    list_documents,
    list_templates_filtered,
    rollback_document_to_version,
)
from backend.models.document import WorkflowRollbackRequest
from backend.services.template_service import resolve_template_thumbnail_path
from backend.services.workflow_service import load_document_for_actor
from backend.utils.auth_utils import get_current_user, normalize_role
from backend.utils.response import success_response


router = APIRouter(tags=["Portal"])


@router.get("/templates")
def get_template_catalog(
    document_type: str | None = None,
    sector_key: str | None = None,
) -> dict:
    templates = list_templates_filtered(document_type=document_type, sector_key=sector_key, active_only=True)
    return success_response(
        data={"templates": templates, "count": len(templates)},
        message="Template catalog retrieved successfully.",
    )


@router.get("/templates/{template_id}/thumbnail")
def get_template_thumbnail(template_id: int) -> FileResponse:
    template = get_template_by_id(template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Template not found.")
    thumbnail_path = resolve_template_thumbnail_path(template)
    if not thumbnail_path or not thumbnail_path.exists():
        raise HTTPException(status_code=404, detail="Template thumbnail is not available.")

    media_type = {
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
    }.get(Path(thumbnail_path).suffix.lower(), "application/octet-stream")
    return FileResponse(path=thumbnail_path, filename=thumbnail_path.name, media_type=media_type)


@router.get("/dashboard/summary")
def dashboard_summary(current_user: dict = Depends(get_current_user)) -> dict:
    summary = get_dashboard_summary(current_user)
    return success_response(
        data=summary,
        message="Dashboard summary retrieved successfully.",
    )


@router.get("/documents")
def get_documents(
    document_type: str | None = None,
    sector_key: str | None = None,
    status: str | None = None,
    processing_status: str | None = None,
    limit: int = 100,
    current_user: dict = Depends(get_current_user),
) -> dict:
    documents = list_documents(
        user=current_user,
        document_type=document_type,
        sector_key=sector_key,
        status=status,
        processing_status=processing_status,
        limit=limit,
    )
    return success_response(
        data={"documents": documents, "count": len(documents)},
        message="Documents retrieved successfully.",
    )


@router.get("/documents/{doc_id}")
def get_document_detail(doc_id: int, current_user: dict = Depends(get_current_user)) -> dict:
    document = load_document_for_actor(doc_id, current_user)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")
    return success_response(
        data={
            **document,
            "download_url": f"/download/{document['id']}" if document.get("generated_path") else None,
            "workflow_history": get_workflow_history(doc_id),
            "version_history": get_version_history(doc_id),
        },
        message="Document retrieved successfully.",
    )


@router.get("/documents/{doc_id}/versions")
def get_document_versions(doc_id: int, current_user: dict = Depends(get_current_user)) -> dict:
    document = load_document_for_actor(doc_id, current_user)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")
    versions = get_version_history(doc_id)
    return success_response(
        data={"doc_id": doc_id, "versions": versions, "count": len(versions)},
        message="Version history retrieved successfully.",
    )


@router.post("/documents/{doc_id}/rollback")
def rollback_document_version(
    doc_id: int,
    payload: WorkflowRollbackRequest,
    current_user: dict = Depends(get_current_user),
) -> dict:
    if normalize_role(current_user.get("role")) != "admin":
        raise HTTPException(status_code=403, detail="Administrator privileges are required for this action.")
    if payload.doc_id != doc_id:
        raise HTTPException(status_code=400, detail="Document id in path and payload must match.")
    document = get_document_by_id(doc_id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")
    updated_document = rollback_document_to_version(
        document_id=doc_id,
        version_number=payload.version_number,
        changed_by=current_user["id"],
        actor_role=current_user["role"],
        notes=payload.notes,
    )
    if not updated_document:
        raise HTTPException(status_code=404, detail="Requested version could not be found.")
    return success_response(
        data={
            "doc_id": updated_document["id"],
            "version": updated_document["version"],
            "stage": updated_document["stage"],
            "status": updated_document["status"],
            "rolled_back_to_version": payload.version_number,
        },
        message="Document rolled back successfully.",
    )
