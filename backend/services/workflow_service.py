from __future__ import annotations

from fastapi import HTTPException

from backend.database.db import get_document_by_id


def _is_admin_role(role: str | None) -> bool:
    return str(role or "").strip().lower() in {"admin", "administrator", "administrative"}


def load_document_for_actor(doc_id: int, current_user: dict) -> dict | None:
    role = current_user.get("role")
    if _is_admin_role(role):
        return get_document_by_id(doc_id)
    if role == "mentor":
        document = get_document_by_id(doc_id)
        if document and document.get("assigned_mentor_id") == current_user["id"]:
            return document
        return None
    return get_document_by_id(doc_id, current_user["id"])


def validate_workflow_transition(
    current_stage: str,
    current_status: str,
    target_stage: str,
    target_status: str,
    actor_role: str,
) -> None:
    if actor_role == "user":
        if target_stage != "draft" or target_status not in {"pending", "rejected"}:
            raise HTTPException(status_code=403, detail="Founders can only manage draft-stage documents.")
        return

    if actor_role == "mentor":
        allowed_targets = {
            ("mentor_review", "pending"),
            ("draft", "rejected"),
            ("admin_review", "pending"),
        }
        if (target_stage, target_status) not in allowed_targets:
            raise HTTPException(
                status_code=403,
                detail="Mentors can comment, return drafts for corrections, or forward them to administration.",
            )
        if current_stage not in {"mentor_review", "draft"}:
            raise HTTPException(status_code=409, detail="This document is not currently in a mentor-manageable stage.")
        return

    if _is_admin_role(actor_role):
        allowed_targets = {
            ("admin_review", "pending"),
            ("draft", "rejected"),
            ("approved", "approved"),
        }
        if (target_stage, target_status) not in allowed_targets:
            raise HTTPException(status_code=403, detail="Administrators can return drafts or finalize approvals.")
        return

    raise HTTPException(status_code=403, detail="Unsupported workflow actor.")
