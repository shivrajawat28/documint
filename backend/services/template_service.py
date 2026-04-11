from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from fastapi import HTTPException

from backend.database.db import create_template, get_active_template, get_active_template_for_sector, get_template_by_id, list_templates
from backend.services.extraction import extract_text
from backend.utils.domain import get_document_type, get_sector, infer_sector_from_document_type
from backend.utils.file_handler import TEMPLATES_DIR, ensure_runtime_directories

try:
    from docx import Document
except ImportError:  # pragma: no cover - dependency driven
    Document = None


DEFAULT_TEMPLATE_DEFINITIONS = {
    "invoice": {
        "name": "Default Invoice",
        "heading": "DocuMint Invoice Template",
        "paragraphs": [
            "Company Name: {{company_name}}",
            "Service: {{service}}",
            "Invoice Date: {{date}}",
            "Amount: {{amount}}",
            "Payment Terms: {{payment_terms}}",
        ],
    },
    "mou": {
        "name": "Default MOU",
        "heading": "DocuMint Memorandum of Understanding",
        "paragraphs": [
            "This MOU is entered into with {{company_name}}.",
            "Purpose / Service: {{service}}",
            "Effective Date: {{date}}",
            "Commercial Value: {{amount}}",
            "Payment Terms: {{payment_terms}}",
        ],
    },
    "work_order": {
        "name": "Default Work Order",
        "heading": "DocuMint Work Order Template",
        "paragraphs": [
            "Client: {{company_name}}",
            "Scope of Work: {{service}}",
            "Work Order Date: {{date}}",
            "Approved Value: {{amount}}",
            "Payment Terms: {{payment_terms}}",
        ],
    },
    "purchase_order": {
        "name": "Default Purchase Order",
        "heading": "DocuMint Purchase Order",
        "paragraphs": [
            "Purchaser: {{company_name}}",
            "Ordered Item / Service: {{service}}",
            "Order Date: {{date}}",
            "Order Value: {{amount}}",
            "Payment Terms: {{payment_terms}}",
            "Delivery Window: {{delivery_schedule}}",
        ],
    },
    "agreement": {
        "name": "Default Agreement",
        "heading": "DocuMint Service Agreement",
        "paragraphs": [
            "Agreement Party: {{company_name}}",
            "Subject Matter: {{service}}",
            "Effective Date: {{date}}",
            "Commercial Terms: {{amount}}",
            "Payment Terms: {{payment_terms}}",
            "Jurisdiction: {{jurisdiction}}",
        ],
    },
    "compliance_document": {
        "name": "Default Compliance Document",
        "heading": "DocuMint Compliance Pack",
        "paragraphs": [
            "Company: {{company_name}}",
            "Compliance Scope: {{service}}",
            "Audit / Review Date: {{date}}",
            "Associated Budget: {{amount}}",
            "Control Terms: {{payment_terms}}",
            "Compliance Standard: {{compliance_standard}}",
        ],
    },
}
PLACEHOLDER_PATTERN = re.compile(r"\{\{\s*([^{}]+?)\s*\}\}")
DEFAULT_EXTRACTION_FIELDS = [
    "company_name",
    "amount",
    "service",
    "date",
    "payment_terms",
    "gst_number",
    "delivery_schedule",
    "jurisdiction",
    "compliance_standard",
]
FIELD_SYNONYMS = {
    "company_name": {"company", "client", "client_name", "vendor", "supplier", "customer", "party_name"},
    "amount": {"total", "price", "value", "invoice_total", "contract_value", "commercial_value", "approved_value"},
    "service": {"scope", "scope_of_work", "description", "purpose", "subject", "services"},
    "date": {"invoice_date", "effective_date", "work_order_date", "issue_date", "start_date"},
    "payment_terms": {"terms", "payment_term", "net_terms", "payment"},
    "gst_number": {"gst", "gst_no", "gst_id", "gstin", "tax_id", "vat_number"},
    "delivery_schedule": {"delivery_date", "delivery_window", "delivery_timeline", "schedule"},
    "jurisdiction": {"governing_law", "legal_jurisdiction"},
    "compliance_standard": {"control_framework", "standard", "certification"},
}


def ensure_default_templates() -> None:
    ensure_runtime_directories()
    if Document is None:
        return
    for document_type, definition in DEFAULT_TEMPLATE_DEFINITIONS.items():
        template_path = TEMPLATES_DIR / f"{document_type}.docx"
        document_meta = get_document_type(document_type)
        default_sector = get_sector(document_meta["default_sector"])
        if not template_path.exists():
            document = Document()
            document.add_heading(definition["heading"], level=0)
            for paragraph in definition["paragraphs"]:
                document.add_paragraph(paragraph)
            document.save(template_path)
        if not list_templates(document_type=document_type):
            placeholders = extract_placeholders_from_template(template_path)
            create_template(
                name=definition["name"],
                document_type=document_type,
                sector_key=default_sector["key"],
                original_filename=template_path.name,
                stored_filename=template_path.name,
                storage_path=str(template_path),
                placeholders=placeholders,
                metadata={
                    "default": True,
                    "placeholder_count": len(placeholders),
                    "sector_key": default_sector["key"],
                },
                created_by=None,
                activate=True,
            )


def extract_placeholders_from_template(template_path: str | Path) -> list[str]:
    text = extract_template_text(template_path)
    placeholders = PLACEHOLDER_PATTERN.findall(text)
    unique: list[str] = []
    seen: set[str] = set()
    for placeholder in placeholders:
        cleaned = placeholder.strip()
        if cleaned and cleaned not in seen:
            unique.append(cleaned)
            seen.add(cleaned)
    return unique


def extract_template_text(template_path: str | Path) -> str:
    resolved_path = Path(template_path)
    return extract_text(str(resolved_path), resolved_path.suffix or ".docx")


def normalize_field_key(name: str) -> str:
    normalized = re.sub(r"[^a-zA-Z0-9]+", "_", name.strip().lower()).strip("_")
    return normalized or name.strip().lower()


def get_template_for_generation(
    document_type: str,
    template_id: int | None = None,
    sector_key: str | None = None,
) -> dict[str, Any]:
    template: dict[str, Any] | None
    if template_id:
        template = get_template_by_id(template_id)
    elif sector_key:
        template = get_active_template_for_sector(document_type, sector_key) or get_active_template(document_type)
    else:
        inferred_sector = infer_sector_from_document_type(document_type)
        template = get_active_template_for_sector(document_type, inferred_sector["key"]) or get_active_template(document_type)
    if not template:
        raise HTTPException(status_code=404, detail=f"No template found for document type '{document_type}'.")
    return template


def template_supports_direct_docx_generation(template: dict[str, Any]) -> bool:
    return Path(str(template.get("storage_path") or "")).suffix.lower() == ".docx"


def resolve_template_thumbnail_path(template: dict[str, Any]) -> Path | None:
    metadata = template.get("metadata") or {}
    thumbnail_path = Path(str(metadata.get("thumbnail_path") or "")).expanduser() if metadata.get("thumbnail_path") else None
    if thumbnail_path and thumbnail_path.exists():
        return thumbnail_path

    template_path = Path(str(template.get("storage_path") or "")).expanduser()
    if template_path.exists() and template_path.suffix.lower() in {".png", ".jpg", ".jpeg"}:
        return template_path
    return None


def get_target_fields(
    document_type: str | None = None,
    template_id: int | None = None,
    sector_key: str | None = None,
) -> list[str]:
    fields = {normalize_field_key(field_name) for field_name in DEFAULT_EXTRACTION_FIELDS}
    template: dict[str, Any] | None = None
    if template_id is not None:
        template = get_template_for_generation(document_type or "invoice", template_id, sector_key=sector_key)
    elif document_type:
        template = get_active_template(document_type, sector_key=sector_key)
    if template:
        for placeholder in template.get("placeholders", []):
            fields.add(normalize_field_key(placeholder))
    return sorted(fields)


def get_required_fields(
    document_type: str | None = None,
    template_id: int | None = None,
    sector_key: str | None = None,
) -> list[str]:
    required_fields: list[str] = []
    template: dict[str, Any] | None = None

    if template_id is not None:
        template = get_template_for_generation(document_type or "invoice", template_id, sector_key=sector_key)
    elif document_type:
        template = get_active_template(document_type, sector_key=sector_key)

    if template:
        required_fields.extend(template.get("placeholders", []))
    if document_type:
        required_fields.append("company_name")
        if document_type in {"invoice", "work_order", "purchase_order"}:
            required_fields.extend(["service", "amount", "date"])
        elif document_type in {"mou", "agreement", "compliance_document"}:
            required_fields.extend(["service", "date"])
        if document_type == "agreement":
            required_fields.append("jurisdiction")
        if document_type == "purchase_order":
            required_fields.append("delivery_schedule")
        if document_type == "compliance_document":
            required_fields.append("compliance_standard")

    normalized: list[str] = []
    seen: set[str] = set()
    for field_name in required_fields:
        normalized_field = normalize_field_key(field_name)
        if normalized_field and normalized_field not in seen:
            seen.add(normalized_field)
            normalized.append(normalized_field)
    return normalized


def build_field_mapping(
    extracted_data: dict[str, Any],
    placeholders: list[str],
) -> dict[str, Any]:
    mapped_fields: dict[str, Any] = {}
    resolved_values: dict[str, str] = {}
    missing_placeholders: list[str] = []
    matched_input_fields: set[str] = set()
    normalized_input = {
        normalize_field_key(key): {"source_field": key, "value": str(value or "").strip()}
        for key, value in extracted_data.items()
    }

    for raw_placeholder in placeholders:
        normalized_placeholder = normalize_field_key(raw_placeholder)
        source_field, value, confidence = _match_placeholder(
            normalized_placeholder=normalized_placeholder,
            normalized_input=normalized_input,
        )
        is_missing = not bool(value)
        mapped_fields[raw_placeholder] = {
            "placeholder": raw_placeholder,
            "normalized_placeholder": normalized_placeholder,
            "source_field": source_field,
            "value": value,
            "confidence": confidence,
            "matched": not is_missing,
        }
        resolved_values[raw_placeholder] = value
        if source_field:
            matched_input_fields.add(normalize_field_key(source_field))
        if is_missing:
            missing_placeholders.append(raw_placeholder)

    return {
        "mapped_fields": mapped_fields,
        "resolved_values": resolved_values,
        "missing_placeholders": missing_placeholders,
        "ignored_fields": sorted(
            normalized_key
            for normalized_key, payload in normalized_input.items()
            if payload["value"] and normalized_key not in matched_input_fields
        ),
    }


def _match_placeholder(
    normalized_placeholder: str,
    normalized_input: dict[str, dict[str, str]],
) -> tuple[str, str, float]:
    direct = normalized_input.get(normalized_placeholder)
    if direct and direct["value"]:
        return direct["source_field"], direct["value"], 1.0

    preferred_fields = FIELD_SYNONYMS.get(normalized_placeholder, set())
    for preferred in preferred_fields:
        candidate = normalized_input.get(normalize_field_key(preferred))
        if candidate and candidate["value"]:
            return candidate["source_field"], candidate["value"], 0.92

    for canonical_field, synonyms in FIELD_SYNONYMS.items():
        if normalized_placeholder in {normalize_field_key(canonical_field), *{normalize_field_key(item) for item in synonyms}}:
            candidate = normalized_input.get(normalize_field_key(canonical_field))
            if candidate and candidate["value"]:
                return candidate["source_field"], candidate["value"], 0.88

    placeholder_tokens = set(normalized_placeholder.split("_"))
    best_match: tuple[str, str, float] = ("", "", 0.0)
    for normalized_key, payload in normalized_input.items():
        if not payload["value"]:
            continue
        candidate_tokens = set(normalized_key.split("_"))
        overlap = len(placeholder_tokens & candidate_tokens)
        score = overlap / max(len(placeholder_tokens), len(candidate_tokens), 1)
        if normalized_placeholder in normalized_key or normalized_key in normalized_placeholder:
            score = max(score, 0.75)
        if score > best_match[2]:
            best_match = (payload["source_field"], payload["value"], round(score, 2))
    if best_match[2] >= 0.5:
        return best_match
    return "", "", 0.0
