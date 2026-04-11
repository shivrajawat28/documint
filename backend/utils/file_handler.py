from __future__ import annotations

import os
import shutil
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile


BASE_DIR = Path(__file__).resolve().parent.parent
STORAGE_DIR = Path(os.getenv("DOCUMINT_STORAGE_DIR", str(BASE_DIR / "storage")))
UPLOAD_DIR = STORAGE_DIR / "uploads"
GENERATED_DIR = STORAGE_DIR / "generated"
VECTOR_STORE_DIR = STORAGE_DIR / "vector_store"
SIGNATURE_DIR = STORAGE_DIR / "signatures"
TEMPLATE_THUMBNAIL_DIR = STORAGE_DIR / "template_thumbnails"
TEMPLATES_DIR = Path(os.getenv("DOCUMINT_TEMPLATE_DIR", str(BASE_DIR / "templates")))
ALLOWED_EXTENSIONS = {".pdf", ".docx"}
SIGNATURE_EXTENSIONS = {".png", ".jpg", ".jpeg"}
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg"}
TEMPLATE_EXTENSIONS = {".docx", ".txt", ".pdf", ".ppt", ".pptx", ".jpg", ".jpeg", ".png"}


def ensure_runtime_directories() -> None:
    for path in (
        STORAGE_DIR,
        UPLOAD_DIR,
        GENERATED_DIR,
        VECTOR_STORE_DIR,
        SIGNATURE_DIR,
        TEMPLATE_THUMBNAIL_DIR,
        TEMPLATES_DIR,
    ):
        path.mkdir(parents=True, exist_ok=True)


def validate_extension(filename: str, allowed_extensions: set[str] | None = None) -> str:
    extension = Path(filename).suffix.lower()
    permitted = allowed_extensions or ALLOWED_EXTENSIONS
    if extension not in permitted:
        raise HTTPException(status_code=400, detail="Only supported file types can be uploaded.")
    return extension


def generate_storage_name(filename: str) -> str:
    extension = validate_extension(filename)
    return f"{uuid4().hex}{extension}"


def save_upload_file(upload_file: UploadFile) -> dict[str, str]:
    return save_file_to_directory(upload_file=upload_file, destination_dir=UPLOAD_DIR)


def save_template_file(upload_file: UploadFile, name_hint: str | None = None) -> dict[str, str]:
    extension = validate_extension(upload_file.filename or "template.docx", allowed_extensions=TEMPLATE_EXTENSIONS)
    ensure_runtime_directories()
    slug = (name_hint or "template").strip().lower().replace(" ", "_")
    stored_filename = f"{slug}_{uuid4().hex}{extension}"
    return save_file_to_directory(upload_file=upload_file, destination_dir=TEMPLATES_DIR, stored_filename=stored_filename)


def save_signature_file(upload_file: UploadFile, name_hint: str | None = None) -> dict[str, str]:
    extension = validate_extension(upload_file.filename or "signature.png", allowed_extensions=SIGNATURE_EXTENSIONS)
    ensure_runtime_directories()
    slug = (name_hint or "signature").strip().lower().replace(" ", "_")
    stored_filename = f"{slug}_{uuid4().hex}{extension}"
    return save_file_to_directory(upload_file=upload_file, destination_dir=SIGNATURE_DIR, stored_filename=stored_filename)


def save_template_thumbnail(upload_file: UploadFile, name_hint: str | None = None) -> dict[str, str]:
    extension = validate_extension(upload_file.filename or "template-thumbnail.png", allowed_extensions=IMAGE_EXTENSIONS)
    ensure_runtime_directories()
    slug = (name_hint or "template_thumbnail").strip().lower().replace(" ", "_")
    stored_filename = f"{slug}_{uuid4().hex}{extension}"
    return save_file_to_directory(
        upload_file=upload_file,
        destination_dir=TEMPLATE_THUMBNAIL_DIR,
        stored_filename=stored_filename,
    )


def save_file_to_directory(
    upload_file: UploadFile,
    destination_dir: Path,
    stored_filename: str | None = None,
) -> dict[str, str]:
    ensure_runtime_directories()
    destination_dir.mkdir(parents=True, exist_ok=True)
    saved_name = stored_filename or generate_storage_name(upload_file.filename or "document.pdf")
    destination = destination_dir / saved_name
    upload_file.file.seek(0)
    with destination.open("wb") as buffer:
        shutil.copyfileobj(upload_file.file, buffer)
    return {
        "original_filename": upload_file.filename or saved_name,
        "stored_filename": saved_name,
        "extension": destination.suffix.lower(),
        "path": str(destination),
    }


def delete_local_file(path: str | Path) -> None:
    file_path = Path(path)
    if file_path.exists():
        file_path.unlink()
