from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, UploadFile

from backend.database.db import create_document_placeholder, generate_tracking_id
from backend.services.processing_service import process_uploaded_document
from backend.utils.auth_utils import get_current_user
from backend.utils.file_handler import save_upload_file
from backend.utils.domain import get_sector, infer_sector_from_document_type
from backend.utils.logging_utils import get_logger, log_event
from backend.utils.response import success_response


router = APIRouter(tags=["Upload"])
logger = get_logger(__name__)


@router.post("/upload")
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    sector_key: str | None = Form(default=None),
    document_type: str | None = Form(default=None),
    template_id: int | None = Form(default=None),
    current_user: dict = Depends(get_current_user),
) -> dict:
    saved_file = save_upload_file(file)
    sector = get_sector(sector_key) if sector_key else infer_sector_from_document_type(document_type)
    tracking_id = generate_tracking_id(sector["key"], sector["code"]) if sector_key else None
    document = create_document_placeholder(
        user_id=current_user["id"],
        tracking_id=tracking_id,
        sector_key=sector["key"],
        sector_label=sector["label"],
        original_filename=saved_file["original_filename"],
        stored_filename=saved_file["stored_filename"],
        file_type=saved_file["extension"].replace(".", ""),
        storage_path=saved_file["path"],
        document_type=document_type,
        template_id=template_id,
        actor_role=current_user["role"],
    )
    background_tasks.add_task(process_uploaded_document, document["id"])
    log_event(
        logger,
        "document_upload_queued",
        document_id=document["id"],
        tracking_id=tracking_id,
        sector_key=sector["key"],
        document_type=document_type,
        template_id=template_id,
        user_id=current_user["id"],
    )
    return success_response(
        data={
            "doc_id": document["id"],
            "tracking_id": document.get("tracking_id"),
            "sector_key": document.get("sector_key"),
            "sector_label": document.get("sector_label"),
            "original_filename": document["original_filename"],
            "document_type": document.get("document_type"),
            "template_id": document.get("template_id"),
            "processing_status": document["processing_status"],
            "processing_error": document["processing_error"],
            "raw_text_preview": "",
            "extracted_data": document["extracted_data"],
            "validation": document["validation"],
            "field_mapping": document["field_mapping"],
            "workflow": {
                "stage": document["stage"],
                "status": document["status"],
            },
        },
        message="Document uploaded successfully and queued for AI processing.",
    )
