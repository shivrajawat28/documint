from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from backend.database.db import (
    assign_mentor_to_founder,
    create_template,
    delete_template,
    get_template_by_id,
    list_templates_filtered,
    list_users,
    update_user,
    update_user_signature,
)
from backend.models.document import MentorAssignmentRequest
from backend.models.user import UserUpdateRequest
from backend.services.rag_service import sync_vector_store
from backend.services.template_service import extract_placeholders_from_template, extract_template_text, resolve_template_thumbnail_path
from backend.utils.auth_utils import require_admin
from backend.utils.domain import get_sector
from backend.utils.file_handler import delete_local_file, save_signature_file, save_template_file, save_template_thumbnail
from backend.utils.response import success_response


router = APIRouter(prefix="/admin", tags=["Admin"])


@router.post("/upload-template")
@router.post("/templates/upload")
async def upload_template(
    file: UploadFile = File(...),
    thumbnail: UploadFile | None = File(default=None),
    document_type: str = Form(...),
    sector_key: str = Form(default="technology"),
    name: str | None = Form(default=None),
    activate: bool = Form(default=True),
    current_user: dict = Depends(require_admin),
) -> dict:
    saved_file = save_template_file(file, name_hint=name or document_type)
    saved_thumbnail = save_template_thumbnail(thumbnail, name_hint=f"{name or document_type}_thumb") if thumbnail else None
    sector = get_sector(sector_key)
    try:
        placeholders = extract_placeholders_from_template(saved_file["path"])
        file_extension = Path(saved_file["path"]).suffix.lower()
        template_text = extract_template_text(saved_file["path"])
        template_mode = "placeholder_template" if placeholders else "reference_asset"
        template = create_template(
            name=name or f"{document_type.title()} Template",
            document_type=document_type,
            sector_key=sector["key"],
            original_filename=saved_file["original_filename"],
            stored_filename=saved_file["stored_filename"],
            storage_path=saved_file["path"],
            placeholders=placeholders,
            metadata={
                "placeholder_count": len(placeholders),
                "text_preview": template_text[:500],
                "sector_key": sector["key"],
                "file_extension": file_extension,
                "supports_direct_generation": file_extension == ".docx",
                "reference_asset": file_extension in {".ppt", ".jpg", ".jpeg", ".png"},
                "template_mode": template_mode,
                "requires_manual_field_layout": not bool(placeholders),
                "thumbnail_path": saved_thumbnail["path"] if saved_thumbnail else "",
                "thumbnail_filename": saved_thumbnail["stored_filename"] if saved_thumbnail else "",
            },
            created_by=current_user["id"],
            activate=activate,
        )
        sync_vector_store()
    except Exception:
        if saved_thumbnail:
            delete_local_file(saved_thumbnail["path"])
        delete_local_file(saved_file["path"])
        raise

    return success_response(
        data={
            "template_id": template["id"],
            "name": template["name"],
            "document_type": template["document_type"],
            "sector_key": template["sector_key"],
            "original_filename": template["original_filename"],
            "version": template["version"],
            "placeholders": template["placeholders"],
            "is_active": template["is_active"],
            "metadata": template["metadata"],
        },
        message="Template uploaded and activated successfully.",
    )


@router.get("/templates")
def get_templates(
    document_type: str | None = None,
    sector_key: str | None = None,
    current_user: dict = Depends(require_admin),
) -> dict:
    templates = list_templates_filtered(document_type=document_type, sector_key=sector_key, active_only=False)
    return success_response(
        data={"templates": templates, "count": len(templates)},
        message="Templates retrieved successfully.",
    )


@router.delete("/templates/{template_id}")
def remove_template(template_id: int, current_user: dict = Depends(require_admin)) -> dict:
    template = get_template_by_id(template_id, include_deleted=True)
    if not template or template.get("deleted_at"):
        raise HTTPException(status_code=404, detail="Template not found.")
    deleted_template = delete_template(template_id, current_user["id"])
    if not deleted_template:
        raise HTTPException(status_code=404, detail="Template could not be deleted.")
    if not bool(template.get("metadata", {}).get("default")):
        delete_local_file(template["storage_path"])
        thumbnail_path = resolve_template_thumbnail_path(template)
        if thumbnail_path and Path(template["storage_path"]).resolve() != thumbnail_path.resolve():
            delete_local_file(thumbnail_path)
    sync_vector_store()
    return success_response(
        data={
            "template_id": deleted_template["id"],
            "name": deleted_template["name"],
            "deleted_at": deleted_template.get("deleted_at"),
        },
        message="Template deleted successfully.",
    )


@router.get("/users")
def get_admin_users(current_user: dict = Depends(require_admin)) -> dict:
    founders = list_users(role="user")
    mentors = list_users(role="mentor")
    admins = list_users(role="admin")
    administratives = list_users(role="administrative")
    return success_response(
        data={
            "owners": founders,
            "founders": founders,  # keep for backward compatibility
            "mentors": mentors,
            "admins": admins,
            "administratives": administratives,
        },
        message="Admin user directory retrieved successfully.",
    )


@router.patch("/users/{user_id}")
def update_user_details(user_id: int, payload: UserUpdateRequest, current_user: dict = Depends(require_admin)) -> dict:
    if payload.role and payload.role not in {"user", "mentor", "admin", "administrative"}:
        raise HTTPException(status_code=400, detail="Invalid role specified.")
    
    updated_user = update_user(
        user_id=user_id,
        role=payload.role,
        department=payload.department,
    )
    if not updated_user:
        raise HTTPException(status_code=404, detail="User not found.")
        
    return success_response(
        data={
            "user_id": updated_user["id"],
            "role": updated_user.get("role"),
            "department": updated_user.get("department"),
        },
        message="User updated successfully.",
    )


@router.post("/assign-mentor")
def assign_mentor(payload: MentorAssignmentRequest, current_user: dict = Depends(require_admin)) -> dict:
    founder = assign_mentor_to_founder(payload.founder_id, payload.mentor_id, current_user["id"])
    if not founder:
        raise HTTPException(status_code=404, detail="Founder or mentor record could not be found.")
    return success_response(
        data={
            "founder_id": founder["id"],
            "founder_name": founder["full_name"],
            "assigned_mentor_id": founder.get("assigned_mentor_id"),
            "assigned_mentor_name": founder.get("assigned_mentor_name"),
        },
        message="Mentor assigned successfully.",
    )


@router.post("/signature")
async def upload_admin_signature(
    file: UploadFile = File(...),
    current_user: dict = Depends(require_admin),
) -> dict:
    saved_file = save_signature_file(file, name_hint=f"admin_signature_{current_user['id']}")
    updated_user = update_user_signature(
        user_id=current_user["id"],
        signature_path=saved_file["path"],
        signature_filename=saved_file["stored_filename"],
    )
    if not updated_user:
        raise HTTPException(status_code=404, detail="Administrator account could not be updated.")
    return success_response(
        data={
            "user_id": updated_user["id"],
            "has_signature": updated_user.get("has_signature", False),
            "signature_filename": updated_user.get("signature_filename"),
        },
        message="Administrator signature uploaded successfully.",
    )
