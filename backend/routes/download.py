from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse

from backend.database.db import get_document_version
from backend.services.workflow_service import load_document_for_actor
from backend.utils.auth_utils import get_current_user


router = APIRouter(tags=["Download"])


@router.get("/download/{doc_id}")
def download_document(doc_id: int, current_user: dict = Depends(get_current_user)) -> FileResponse:
    document = load_document_for_actor(doc_id, current_user)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")
    generated_path = document.get("generated_path")
    if not generated_path:
        raise HTTPException(status_code=404, detail="Generated document is not available yet.")
    file_path = Path(generated_path)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Generated document file does not exist.")
    return FileResponse(
        path=file_path,
        filename=document.get("generated_filename") or file_path.name,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )


@router.get("/download/{doc_id}/versions/{version_number}")
def download_document_version(
    doc_id: int,
    version_number: int,
    current_user: dict = Depends(get_current_user),
) -> FileResponse:
    document = load_document_for_actor(doc_id, current_user)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")
    version = get_document_version(doc_id, version_number)
    if not version:
        raise HTTPException(status_code=404, detail="Document version not found.")
    generated_path = version.get("generated_path")
    if not generated_path:
        raise HTTPException(status_code=404, detail="The requested version does not have a generated DOCX file.")
    file_path = Path(generated_path)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Generated version file does not exist.")
    return FileResponse(
        path=file_path,
        filename=version.get("generated_filename") or file_path.name,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )
