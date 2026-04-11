from __future__ import annotations

from pathlib import Path

from fastapi import HTTPException

try:
    import pdfplumber
except ImportError:  # pragma: no cover - dependency driven
    pdfplumber = None

try:
    from pypdf import PdfReader
except ImportError:  # pragma: no cover - dependency driven
    PdfReader = None

try:
    from docx import Document
except ImportError:  # pragma: no cover - dependency driven
    Document = None

try:
    from pptx import Presentation
except ImportError:  # pragma: no cover - dependency driven
    Presentation = None


def extract_text_from_pdf(file_path: str) -> str:
    path = Path(file_path)
    extracted_parts: list[str] = []
    if pdfplumber is not None:
        with pdfplumber.open(path) as pdf:
            for page in pdf.pages:
                extracted_parts.append(page.extract_text() or "")
    elif PdfReader is not None:
        reader = PdfReader(str(path))
        for page in reader.pages:
            extracted_parts.append(page.extract_text() or "")
    else:
        raise HTTPException(
            status_code=500,
            detail="PDF extraction dependencies are not installed.",
        )
    return "\n".join(part.strip() for part in extracted_parts if part.strip()).strip()


def extract_text_from_docx(file_path: str) -> str:
    if Document is None:
        raise HTTPException(
            status_code=500,
            detail="DOCX extraction dependency is not installed.",
        )
    document = Document(file_path)
    paragraphs = [paragraph.text.strip() for paragraph in document.paragraphs if paragraph.text.strip()]
    table_cells: list[str] = []
    for table in document.tables:
        for row in table.rows:
            for cell in row.cells:
                if cell.text.strip():
                    table_cells.append(cell.text.strip())
    return "\n".join(paragraphs + table_cells).strip()


def extract_text_from_txt(file_path: str) -> str:
    return Path(file_path).read_text(encoding="utf-8", errors="ignore").strip()


def extract_text_from_pptx(file_path: str) -> str:
    if Presentation is None:
        raise HTTPException(
            status_code=500,
            detail="PPTX extraction dependency is not installed.",
        )
    presentation = Presentation(file_path)
    parts: list[str] = []
    for slide in presentation.slides:
        for shape in slide.shapes:
            text = getattr(shape, "text", "")
            if text and str(text).strip():
                parts.append(str(text).strip())
    return "\n".join(parts).strip()


def extract_text(file_path: str, extension: str) -> str:
    extension = extension.lower()
    if extension == ".pdf":
        return extract_text_from_pdf(file_path)
    if extension == ".docx":
        return extract_text_from_docx(file_path)
    if extension == ".txt":
        return extract_text_from_txt(file_path)
    if extension == ".pptx":
        return extract_text_from_pptx(file_path)
    if extension in {".ppt", ".jpg", ".jpeg", ".png"}:
        return ""
    raise HTTPException(status_code=400, detail="Unsupported file type.")
