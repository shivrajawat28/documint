from __future__ import annotations

from datetime import datetime
from typing import Any

from backend.services.ai_service import run_ai_validation
from backend.services.template_service import DEFAULT_EXTRACTION_FIELDS, normalize_field_key


DOCUMENT_TYPE_RULES = {
    "invoice": {
        "required_fields": ["company_name", "amount", "service", "date", "payment_terms"],
    },
    "mou": {
        "required_fields": ["company_name", "service", "date"],
    },
    "work_order": {
        "required_fields": ["company_name", "service", "amount", "date"],
    },
    "purchase_order": {
        "required_fields": ["company_name", "service", "amount", "date", "delivery_schedule"],
    },
    "agreement": {
        "required_fields": ["company_name", "service", "date", "jurisdiction"],
    },
    "compliance_document": {
        "required_fields": ["company_name", "service", "date", "compliance_standard"],
    },
}


def validate_extracted_data(
    extracted_data: dict[str, Any],
    raw_text: str = "",
    document_type: str | None = None,
    sector_key: str | None = None,
    required_fields: list[str] | None = None,
    field_mapping: dict[str, Any] | None = None,
    rag_context: str = "",
) -> dict[str, Any]:
    errors: list[str] = []
    warnings: list[str] = []
    suggestions: list[str] = []
    effective_required_fields = _resolve_required_fields(document_type, required_fields)
    missing_fields: list[str] = []
    mapping_details = field_mapping or {"mapped_fields": {}, "missing_placeholders": [], "resolved_values": {}}

    for field_name in effective_required_fields:
        normalized = normalize_field_key(field_name)
        value = str(extracted_data.get(normalized) or extracted_data.get(field_name) or "").strip()
        if not value:
            missing_fields.append(field_name)
            errors.append(f"{field_name} is missing.")
            suggestions.append(f"Provide or correct the value for {field_name}.")

    amount_value = _pick_value(extracted_data, "amount")
    if amount_value:
        normalized_amount = amount_value.replace(",", "").replace("$", "").strip()
        try:
            float(normalized_amount)
        except ValueError:
            errors.append("amount could not be interpreted as a numeric value.")
            suggestions.append("Normalize amount into a numeric string such as 1500.00.")

    date_value = _pick_value(extracted_data, "date")
    if date_value and not _looks_like_supported_date(date_value):
        warnings.append("date uses a non-standard format.")
        suggestions.append("Normalize date into YYYY-MM-DD for downstream workflow automation.")

    payment_terms_value = _pick_value(extracted_data, "payment_terms")
    if (document_type in {"invoice", "purchase_order", "agreement"} or sector_key == "finance") and not payment_terms_value:
        warnings.append("payment terms are missing or unclear.")
        suggestions.append("Add explicit payment terms so downstream approvals and collections stay predictable.")

    if raw_text and len(raw_text.strip()) < 80:
        warnings.append("The uploaded document contains limited text; extraction confidence may be reduced.")

    if sector_key == "finance" and not amount_value:
        errors.append("Finance documents should include an amount or commercial value.")
    gst_number_value = _pick_value(extracted_data, "gst_number")
    if (
        document_type == "invoice"
        or sector_key == "finance"
    ) and not gst_number_value and "gst" not in raw_text.lower() and "tax" not in raw_text.lower():
        warnings.append("GST number is not detected.")
        suggestions.append("Confirm whether GST, VAT, or another tax identifier should be added before final release.")
    if sector_key == "legal" and not _pick_value(extracted_data, "jurisdiction") and document_type == "agreement":
        warnings.append("Legal agreements should include a jurisdiction or governing law.")
        suggestions.append("Add a jurisdiction placeholder or provide the governing law before final approval.")
    if sector_key == "manufacturing" and document_type in {"work_order", "purchase_order"}:
        if not _pick_value(extracted_data, "delivery_schedule"):
            warnings.append("Manufacturing workflows usually require a delivery schedule or fulfillment window.")
            suggestions.append("Capture delivery timing to reduce downstream operational ambiguity.")
    if sector_key == "technology" and document_type == "compliance_document":
        if not _pick_value(extracted_data, "compliance_standard"):
            errors.append("Compliance documents should reference the target standard or control framework.")

    for placeholder, payload in mapping_details.get("mapped_fields", {}).items():
        if not payload.get("matched"):
            errors.append(f"Template placeholder '{placeholder}' could not be mapped to extracted data.")
        elif float(payload.get("confidence", 0.0)) < 0.75:
            warnings.append(
                f"Template placeholder '{placeholder}' was filled using a low-confidence field match."
            )

    ai_review = run_ai_validation(
        raw_text=raw_text,
        extracted_data=extracted_data,
        document_type=document_type,
        sector_key=sector_key,
        required_fields=effective_required_fields,
        context=rag_context,
    )
    errors.extend(item for item in ai_review["errors"] if item not in errors)
    warnings.extend(item for item in ai_review["warnings"] if item not in warnings)
    suggestions.extend(item for item in ai_review["suggestions"] if item not in suggestions)

    return {
        "is_valid": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "suggestions": suggestions,
        "missing_fields": missing_fields,
        "mapped_fields": mapping_details.get("mapped_fields", {}),
        "ai_review": ai_review,
    }


def _resolve_required_fields(document_type: str | None, required_fields: list[str] | None) -> list[str]:
    requested = required_fields or []
    document_type_fields = DOCUMENT_TYPE_RULES.get(document_type or "", {}).get("required_fields", [])
    combined = requested + document_type_fields
    if not combined:
        combined = DEFAULT_EXTRACTION_FIELDS
    seen: set[str] = set()
    result: list[str] = []
    for field_name in combined:
        normalized = normalize_field_key(field_name)
        if normalized not in seen:
            seen.add(normalized)
            result.append(normalized)
    return result


def _pick_value(extracted_data: dict[str, Any], field_name: str) -> str:
    return str(extracted_data.get(field_name) or extracted_data.get(normalize_field_key(field_name)) or "").strip()


def _looks_like_supported_date(date_value: str) -> bool:
    known_formats = ("%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y", "%B %d, %Y", "%d %B %Y")
    for date_format in known_formats:
        try:
            datetime.strptime(date_value, date_format)
            return True
        except ValueError:
            continue
    return False
