from fastapi import APIRouter, Depends, HTTPException

from backend.database.db import (
    finalize_document_approval,
    get_document_by_id,
    get_version_history,
    get_workflow_history,
    rollback_document_to_version,
    update_workflow,
)
from backend.models.document import (
    WorkflowCommentRequest,
    WorkflowDecisionRequest,
    WorkflowMentorReviewRequest,
    WorkflowRollbackRequest,
    WorkflowUpdateRequest,
)
from backend.services.signature_service import apply_signature_to_docx
from backend.services.workflow_service import load_document_for_actor, validate_workflow_transition
from backend.utils.auth_utils import get_current_user, require_roles
from backend.utils.response import success_response


router = APIRouter(tags=["Workflow"])


@router.get("/workflow/{doc_id}")
def get_workflow(doc_id: int, current_user: dict = Depends(get_current_user)) -> dict:
    document = load_document_for_actor(doc_id, current_user)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")
    return success_response(
        data={
            "doc_id": document["id"],
            "tracking_id": document.get("tracking_id"),
            "document_type": document.get("document_type"),
            "template_name": document.get("template_name"),
            "template_id": document.get("template_id"),
            "sector_key": document.get("sector_key"),
            "sector_label": document.get("sector_label"),
            "generated_filename": document.get("generated_filename"),
            "generated_path": document.get("generated_path"),
            "download_url": f"/download/{document['id']}" if document.get("generated_path") else None,
            "stage": document["stage"],
            "status": document["status"],
            "processing_status": document["processing_status"],
            "processing_error": document["processing_error"],
            "version": document["version"],
            "assigned_mentor_id": document.get("assigned_mentor_id"),
            "assigned_mentor_name": document.get("assigned_mentor_name"),
            "current_holder": document.get("current_holder"),
            "extracted_data": document["extracted_data"],
            "insights": document.get("insights", {}),
            "validation": document["validation"],
            "field_mapping": document["field_mapping"],
            "workflow_history": get_workflow_history(doc_id),
            "version_history": get_version_history(doc_id),
        },
        message="Workflow details retrieved successfully.",
    )


@router.post("/workflow/mentor-review")
def mentor_review_document(
    payload: WorkflowMentorReviewRequest,
    current_user: dict = Depends(require_roles("mentor", "admin")),
) -> dict:
    document = load_document_for_actor(payload.doc_id, current_user)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")
    updated_document = update_workflow(
        document_id=payload.doc_id,
        stage=document["stage"],
        status=document["status"],
        notes=payload.notes,
        changed_by=current_user["id"],
        actor_role=current_user["role"],
        action="mentor_review",
        metadata={"review_type": "mentor", "document_stage": document["stage"]},
    )
    return success_response(
        data={
            "doc_id": updated_document["id"],
            "stage": updated_document["stage"],
            "status": updated_document["status"],
            "notes": payload.notes,
        },
        message="Mentor review recorded successfully.",
    )


@router.post("/workflow/comment")
def add_workflow_comment(
    payload: WorkflowCommentRequest,
    current_user: dict = Depends(require_roles("mentor", "admin")),
) -> dict:
    document = load_document_for_actor(payload.doc_id, current_user)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")
    updated_document = update_workflow(
        document_id=payload.doc_id,
        stage=document["stage"],
        status=document["status"],
        notes=payload.notes,
        changed_by=current_user["id"],
        actor_role=current_user["role"],
        action="comment",
        metadata={"comment_type": current_user["role"]},
    )
    return success_response(
        data={
            "doc_id": updated_document["id"],
            "stage": updated_document["stage"],
            "status": updated_document["status"],
            "notes": payload.notes,
        },
        message="Workflow comment recorded successfully.",
    )


@router.post("/workflow/update")
def update_document_workflow(
    payload: WorkflowUpdateRequest,
    current_user: dict = Depends(get_current_user),
) -> dict:
    existing_document = load_document_for_actor(payload.doc_id, current_user)
    if not existing_document:
        raise HTTPException(status_code=404, detail="Document not found.")
    validate_workflow_transition(
        current_stage=existing_document["stage"],
        current_status=existing_document["status"],
        target_stage=payload.stage,
        target_status=payload.status,
        actor_role=current_user["role"],
    )
    updated_document = update_workflow(
        document_id=payload.doc_id,
        stage=payload.stage,
        status=payload.status,
        notes=payload.notes,
        changed_by=current_user["id"],
        actor_role=current_user["role"],
        action="status_update",
    )
    return success_response(
        data={
            "doc_id": updated_document["id"],
            "stage": updated_document["stage"],
            "status": updated_document["status"],
            "notes": payload.notes or "",
        },
        message="Workflow updated successfully.",
    )


@router.post("/workflow/approve")
def approve_document(
    payload: WorkflowDecisionRequest,
    current_user: dict = Depends(require_roles("mentor", "admin")),
) -> dict:
    document = load_document_for_actor(payload.doc_id, current_user)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")
    if current_user["role"] == "mentor":
        if document["stage"] != "mentor_review":
            raise HTTPException(status_code=409, detail="This document is not waiting for mentor approval.")
        updated_document = update_workflow(
            document_id=payload.doc_id,
            stage="admin_review",
            status="pending",
            notes=payload.notes or "Mentor approved the draft and forwarded it to administration.",
            changed_by=current_user["id"],
            actor_role=current_user["role"],
            action="mentor_approve",
            metadata={"approved_by_role": "mentor"},
            current_reviewer_id=None,
            current_reviewer_role="admin",
            preserve_current_reviewer=False,
        )
        return success_response(
            data={
                "doc_id": updated_document["id"],
                "stage": updated_document["stage"],
                "status": updated_document["status"],
                "notes": payload.notes or "Mentor approved the draft and forwarded it to administration.",
            },
            message="Document sent to administration successfully.",
        )

    if document["stage"] != "admin_review":
        raise HTTPException(status_code=409, detail="This document is not waiting for administrative approval.")
    if not document.get("generated_path"):
        raise HTTPException(status_code=409, detail="The unsigned DOCX is not available yet for approval.")
    if not current_user.get("signature_path"):
        raise HTTPException(
            status_code=409,
            detail="Upload an administrator e-signature before approving documents.",
        )

    next_version = int(document.get("version") or 1) + 1
    signed_output = apply_signature_to_docx(
        source_path=document["generated_path"],
        document_id=document["id"],
        version_number=next_version,
        signer_name=current_user["full_name"],
        signature_path=current_user["signature_path"],
    )
    updated_document = finalize_document_approval(
        document_id=payload.doc_id,
        generated_path=signed_output["generated_path"],
        generated_filename=signed_output["generated_filename"],
        changed_by=current_user["id"],
        actor_role=current_user["role"],
        notes=payload.notes or "Document approved and e-signed by administration.",
        signature_metadata={
            "signed_by": current_user["full_name"],
            "signature_filename": current_user.get("signature_filename"),
            "source_version": document.get("version"),
            "approved_version": next_version,
        },
    )
    return success_response(
        data={
            "doc_id": updated_document["id"],
            "stage": updated_document["stage"],
            "status": updated_document["status"],
            "notes": payload.notes or "Document approved and e-signed by administration.",
        },
        message="Document approved successfully.",
    )


@router.post("/workflow/reject")
def reject_document(
    payload: WorkflowDecisionRequest,
    current_user: dict = Depends(require_roles("mentor", "admin")),
) -> dict:
    document = load_document_for_actor(payload.doc_id, current_user)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")
    action = "mentor_reject" if current_user["role"] == "mentor" else "admin_reject"
    default_note = (
        "Mentor requested changes and returned the document to the founder."
        if current_user["role"] == "mentor"
        else "Administration requested changes before final approval."
    )
    updated_document = update_workflow(
        document_id=payload.doc_id,
        stage="draft",
        status="rejected",
        notes=payload.notes or default_note,
        changed_by=current_user["id"],
        actor_role=current_user["role"],
        action=action,
        metadata={"rejected_by_role": current_user["role"]},
        current_reviewer_id=document["user_id"],
        current_reviewer_role="user",
        preserve_current_reviewer=False,
    )
    return success_response(
        data={
            "doc_id": updated_document["id"],
            "stage": updated_document["stage"],
            "status": updated_document["status"],
            "notes": payload.notes or default_note,
        },
        message="Document rejected successfully.",
    )


@router.post("/workflow/rollback")
def rollback_document(
    payload: WorkflowRollbackRequest,
    current_user: dict = Depends(require_roles("admin")),
) -> dict:
    document = get_document_by_id(payload.doc_id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")
    updated_document = rollback_document_to_version(
        document_id=payload.doc_id,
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
