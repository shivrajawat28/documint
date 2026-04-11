from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException

from backend.utils.file_handler import GENERATED_DIR, ensure_runtime_directories

try:
    from docx import Document
    from docx.shared import Inches
except ImportError:  # pragma: no cover - dependency driven
    Document = None
    Inches = None


def apply_signature_to_docx(
    source_path: str,
    document_id: int,
    version_number: int,
    signer_name: str,
    signature_path: str,
) -> dict[str, str]:
    ensure_runtime_directories()
    if Document is None or Inches is None:
        raise HTTPException(status_code=500, detail="DOCX signature dependency is not installed.")

    source_file = Path(source_path)
    if not source_file.exists():
        raise HTTPException(status_code=404, detail="Generated document file does not exist for signature.")

    signature_file = Path(signature_path)
    if not signature_file.exists():
        raise HTTPException(status_code=404, detail="Administrator signature file was not found.")

    document = Document(str(source_file))
    document.add_paragraph("")
    document.add_paragraph("Approved by Administration")
    document.add_paragraph(f"Signed by: {signer_name}")
    document.add_paragraph(f"Signed at: {datetime.now(timezone.utc).isoformat()} UTC")
    document.add_picture(str(signature_file), width=Inches(1.75))

    filename = f"approved_doc_{document_id}_v{version_number}.docx"
    output_path = GENERATED_DIR / filename
    document.save(output_path)
    return {
        "generated_filename": filename,
        "generated_path": str(output_path),
    }
