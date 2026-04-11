from __future__ import annotations

import json
import os
import re
from datetime import date
from typing import Any

from backend.services.template_service import DEFAULT_EXTRACTION_FIELDS, normalize_field_key
from backend.utils.logging_utils import get_logger, log_event

OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
logger = get_logger(__name__)

try:
    from openai import OpenAI
except ImportError:  # pragma: no cover - dependency driven
    OpenAI = None


def is_openai_enabled() -> bool:
    return _configured_ai_mode() == "openai" and bool(os.getenv("OPENAI_API_KEY")) and OpenAI is not None


def get_ai_mode() -> str:
    return "openai" if is_openai_enabled() else "mock"


def extract_data(
    text: str,
    context: str = "",
    target_fields: list[str] | None = None,
    document_type: str | None = None,
    sector_key: str | None = None,
) -> dict[str, Any]:
    normalized_fields = _normalize_target_fields(target_fields)
    if is_openai_enabled():
        try:
            return _extract_with_openai(text, context, normalized_fields, document_type, sector_key)
        except Exception as exc:  # noqa: BLE001
            log_event(logger, "ai_extraction_fallback", reason=str(exc), document_type=document_type, sector_key=sector_key)
            return _extract_with_mock(text, normalized_fields, document_type, sector_key)
    return _extract_with_mock(text, normalized_fields, document_type, sector_key)


def run_ai_validation(
    raw_text: str,
    extracted_data: dict[str, Any],
    document_type: str | None,
    sector_key: str | None,
    required_fields: list[str],
    context: str = "",
) -> dict[str, list[str]]:
    if is_openai_enabled():
        try:
            return _validate_with_openai(raw_text, extracted_data, document_type, sector_key, required_fields, context)
        except Exception as exc:  # noqa: BLE001
            log_event(logger, "ai_validation_fallback", reason=str(exc), document_type=document_type, sector_key=sector_key)
            return _validate_with_mock(raw_text, extracted_data, required_fields)
    return _validate_with_mock(raw_text, extracted_data, required_fields)


def generate_ai_insights(
    raw_text: str,
    extracted_data: dict[str, Any],
    document_type: str | None,
    sector_key: str | None,
    validation: dict[str, Any] | None = None,
    context: str = "",
) -> dict[str, Any]:
    if is_openai_enabled():
        try:
            return _insights_with_openai(raw_text, extracted_data, document_type, sector_key, validation or {}, context)
        except Exception as exc:  # noqa: BLE001
            log_event(logger, "ai_insights_fallback", reason=str(exc), document_type=document_type, sector_key=sector_key)
    return _insights_with_mock(raw_text, extracted_data, document_type, sector_key, validation or {})


def refine_generation_field_mapping(
    extracted_data: dict[str, Any],
    field_mapping: dict[str, Any],
    placeholders: list[str],
    document_type: str | None,
    sector_key: str | None,
    context: str = "",
) -> dict[str, Any]:
    if not placeholders:
        return field_mapping
    if is_openai_enabled():
        try:
            return _refine_mapping_with_openai(
                extracted_data=extracted_data,
                field_mapping=field_mapping,
                placeholders=placeholders,
                document_type=document_type,
                sector_key=sector_key,
                context=context,
            )
        except Exception as exc:  # noqa: BLE001
            log_event(logger, "ai_generation_refinement_fallback", reason=str(exc), document_type=document_type, sector_key=sector_key)
    return _refine_mapping_with_mock(field_mapping)


def _extract_with_openai(
    text: str,
    context: str,
    target_fields: list[str],
    document_type: str | None,
    sector_key: str | None,
) -> dict[str, Any]:
    client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
    system_prompt = (
        "You are DocuMint's production document intelligence engine. "
        "Extract the requested fields from the source document and return strict JSON. "
        "Use the retrieved context to resolve ambiguous terms, but never invent facts."
    )
    prompt_fields = "\n".join(f"- {field_name}" for field_name in target_fields)
    user_prompt = f"""
Document type: {document_type or "unknown"}
Sector: {sector_key or "unknown"}

Retrieved context:
{context[:5000] or "No retrieved context available."}

Source document text:
{text[:15000]}

Return a JSON object using exactly these keys:
{prompt_fields}

If a field is not present, return an empty string for that key.
"""
    response = client.chat.completions.create(
        model=OPENAI_MODEL,
        temperature=0,
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    )
    content = response.choices[0].message.content or "{}"
    return _normalize_extracted_payload(json.loads(content), target_fields)


def _validate_with_openai(
    raw_text: str,
    extracted_data: dict[str, Any],
    document_type: str | None,
    sector_key: str | None,
    required_fields: list[str],
    context: str,
) -> dict[str, list[str]]:
    client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
    response = client.chat.completions.create(
        model=OPENAI_MODEL,
        temperature=0,
        response_format={"type": "json_object"},
        messages=[
            {
                "role": "system",
                "content": (
                    "You validate structured document extraction for DocuMint. "
                    "Return JSON with keys errors, warnings, suggestions. "
                    "Only report issues grounded in the document text or missing required fields."
                ),
            },
            {
                "role": "user",
                "content": f"""
Document type: {document_type or "unknown"}
Sector: {sector_key or "unknown"}
Required fields: {json.dumps(required_fields)}
Extracted data: {json.dumps(extracted_data)}

Retrieved context:
{context[:4000] or "No retrieved context available."}

Source text:
{raw_text[:14000]}
""",
            },
        ],
    )
    content = json.loads(response.choices[0].message.content or "{}")
    return {
        "errors": _ensure_string_list(content.get("errors")),
        "warnings": _ensure_string_list(content.get("warnings")),
        "suggestions": _ensure_string_list(content.get("suggestions")),
    }


def _insights_with_openai(
    raw_text: str,
    extracted_data: dict[str, Any],
    document_type: str | None,
    sector_key: str | None,
    validation: dict[str, Any],
    context: str,
) -> dict[str, Any]:
    content = _call_openai_json(
        system_prompt=(
            "You generate actionable document improvement insights for DocuMint. "
            "Return strict JSON with keys summary, cost_optimization, missing_clauses, improvement_tips. "
            "Ground all insights in the extracted data, validation findings, retrieved context, or source text."
        ),
        user_prompt=f"""
Document type: {document_type or "unknown"}
Sector: {sector_key or "unknown"}
Extracted data: {json.dumps(extracted_data)}
Validation: {json.dumps(validation)}

Retrieved context:
{context[:4000] or "No retrieved context available."}

Source text:
{raw_text[:12000]}
""",
    )
    return _normalize_insights_payload(content)


def _refine_mapping_with_openai(
    extracted_data: dict[str, Any],
    field_mapping: dict[str, Any],
    placeholders: list[str],
    document_type: str | None,
    sector_key: str | None,
    context: str,
) -> dict[str, Any]:
    content = _call_openai_json(
        system_prompt=(
            "You prepare final template values for DocuMint document generation. "
            "Return JSON with keys resolved_values and notes. "
            "resolved_values must only include the provided placeholders. "
            "Use retrieved context to improve formatting and consistency, but never invent absent facts."
        ),
        user_prompt=f"""
Document type: {document_type or "unknown"}
Sector: {sector_key or "unknown"}
Allowed placeholders: {json.dumps(placeholders)}
Extracted data: {json.dumps(extracted_data)}
Current field mapping: {json.dumps(field_mapping)}

Retrieved context:
{context[:5000] or "No retrieved context available."}
""",
    )
    resolved_values = content.get("resolved_values", {})
    current_resolved = dict(field_mapping.get("resolved_values", {}))
    for placeholder in placeholders:
        current_resolved[placeholder] = str(resolved_values.get(placeholder, current_resolved.get(placeholder, "")) or "").strip()
    refined_mapping = dict(field_mapping)
    refined_mapping["resolved_values"] = current_resolved
    refined_mapping["generation_notes"] = _ensure_string_list(content.get("notes"))
    return refined_mapping


def _call_openai_json(system_prompt: str, user_prompt: str) -> dict[str, Any]:
    client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
    response = client.chat.completions.create(
        model=OPENAI_MODEL,
        temperature=0,
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    )
    return json.loads(response.choices[0].message.content or "{}")


def _extract_with_mock(
    text: str,
    target_fields: list[str],
    document_type: str | None,
    sector_key: str | None,
) -> dict[str, Any]:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    defaults = _mock_defaults_for_document(document_type=document_type, sector_key=sector_key, source_text=text)
    result: dict[str, str] = {}
    for field_name in target_fields:
        normalized = normalize_field_key(field_name)
        if normalized == "company_name":
            value = _find_first_match(
                text,
                [
                    r"(?:company|client|customer|vendor|bill to|supplier)\s*[:\-]\s*(.+)",
                    r"(?:between|from)\s+([A-Z][A-Za-z0-9&.,' -]{2,})",
                ],
            ) or _guess_company_name(lines[:3])
        elif normalized == "amount":
            value = _find_first_match(
                text,
                [
                    r"(?:amount|total|invoice total|contract value|approved value|commercial value)\s*[:\-]?\s*([$]?\s?[\d,]+(?:\.\d{1,2})?)",
                    r"([$]\s?[\d,]+(?:\.\d{1,2})?)",
                ],
            )
        elif normalized == "date":
            value = _find_first_match(
                text,
                [
                    r"\b(\d{4}-\d{2}-\d{2})\b",
                    r"\b(\d{2}/\d{2}/\d{4})\b",
                    r"\b([A-Z][a-z]+ \d{1,2}, \d{4})\b",
                ],
            )
        elif normalized == "payment_terms":
            value = _find_first_match(
                text,
                [
                    r"(payment terms?\s*[:\-]\s*.+)",
                    r"\b(net\s+\d{1,3})\b",
                    r"\b(due on receipt)\b",
                ],
            )
        elif normalized == "gst_number":
            value = _find_first_match(
                text,
                [
                    r"(?:gst(?:\s*(?:number|no\.?|id|tin|in))?|gstin|tax(?:\s*id|\s*number)?)\s*[:#\-]?\s*([A-Z0-9-]{6,})",
                ],
            )
        elif normalized == "delivery_schedule":
            value = _find_first_match(
                text,
                [
                    r"(delivery (?:window|schedule|date)\s*[:\-]\s*.+)",
                    r"(fulfillment (?:window|date)\s*[:\-]\s*.+)",
                ],
            )
        elif normalized == "jurisdiction":
            value = _find_first_match(
                text,
                [
                    r"(?:jurisdiction|governing law)\s*[:\-]\s*(.+)",
                ],
            )
        elif normalized == "compliance_standard":
            value = _find_first_match(
                text,
                [
                    r"(?:compliance standard|standard|framework|certification)\s*[:\-]\s*(.+)",
                ],
            )
        else:
            value = _extract_generic_field(lines, field_name)
        result[normalized] = value.strip() or defaults.get(normalized, "")
    return _normalize_extracted_payload(result, target_fields)


def _validate_with_mock(
    raw_text: str,
    extracted_data: dict[str, Any],
    required_fields: list[str],
) -> dict[str, list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    suggestions: list[str] = []
    normalized_text = raw_text.lower()
    for field_name in required_fields:
        key = normalize_field_key(field_name)
        value = str(extracted_data.get(key) or extracted_data.get(field_name) or "").strip()
        if not value:
            errors.append(f"{field_name} is missing from the extracted data.")
            suggestions.append(f"Confirm the source document contains {field_name} or provide it manually.")
            continue
        compact_value = value.lower()
        if len(compact_value) > 6 and compact_value not in normalized_text:
            warnings.append(f"{field_name} could not be confidently matched back to the source text.")
    if not warnings and raw_text.count("\n") < 2:
        warnings.append("The source document appears short; consider manual review before approval.")
    return {"errors": errors, "warnings": warnings, "suggestions": suggestions}


def _insights_with_mock(
    raw_text: str,
    extracted_data: dict[str, Any],
    document_type: str | None,
    sector_key: str | None,
    validation: dict[str, Any],
) -> dict[str, Any]:
    cost_optimization: list[str] = []
    missing_clauses: list[str] = []
    improvement_tips: list[str] = []

    amount = str(extracted_data.get("amount") or "").strip()
    payment_terms = str(extracted_data.get("payment_terms") or "").strip().lower()

    if document_type == "invoice" and amount:
        cost_optimization.append("Review whether an early-payment discount or milestone billing would improve collections.")
    if document_type in {"agreement", "mou"}:
        cost_optimization.append("Check whether service scope and payment triggers can be narrowed to reduce open-ended obligations.")
    if document_type == "purchase_order":
        cost_optimization.append("Consider consolidating delivery windows or batch schedules to reduce operational overhead.")

    if document_type == "invoice" and "gst" not in raw_text.lower() and "tax" not in raw_text.lower():
        missing_clauses.append("GST, VAT, or tax treatment is not explicit.")
    if document_type == "agreement" and "termination" not in raw_text.lower():
        missing_clauses.append("A termination clause is not clearly visible in the source text.")
    if sector_key == "manufacturing" and "delivery" not in raw_text.lower():
        missing_clauses.append("Delivery timing or fulfillment commitments are not clearly defined.")
    if not payment_terms and document_type in {"invoice", "agreement", "purchase_order"}:
        missing_clauses.append("Payment terms are missing or unclear.")

    improvement_tips.extend(_ensure_string_list(validation.get("suggestions")))
    if payment_terms in {"", "due on receipt"}:
        improvement_tips.append("Clarify payment timing with explicit due dates or net terms.")
    if not extracted_data.get("company_name"):
        improvement_tips.append("Confirm the legal entity or client name before final generation.")

    summary = (
        f"DocuMint reviewed the {document_type or 'document'} for {sector_key or 'general'} workflows and generated operational suggestions."
    )
    return _normalize_insights_payload(
        {
            "summary": summary,
            "cost_optimization": cost_optimization,
            "missing_clauses": missing_clauses,
            "improvement_tips": improvement_tips,
        }
    )


def _refine_mapping_with_mock(field_mapping: dict[str, Any]) -> dict[str, Any]:
    refined_mapping = dict(field_mapping)
    refined_mapping["generation_notes"] = []
    refined_mapping["resolved_values"] = {
        placeholder: str(value or "").strip()
        for placeholder, value in field_mapping.get("resolved_values", {}).items()
    }
    return refined_mapping


def _normalize_target_fields(target_fields: list[str] | None) -> list[str]:
    fields = target_fields or DEFAULT_EXTRACTION_FIELDS
    normalized: list[str] = []
    seen: set[str] = set()
    for field_name in fields:
        key = normalize_field_key(field_name)
        if key not in seen:
            normalized.append(key)
            seen.add(key)
    return normalized


def _normalize_extracted_payload(payload: dict[str, Any], target_fields: list[str]) -> dict[str, str]:
    normalized: dict[str, str] = {}
    for field_name in target_fields:
        value = payload.get(field_name, payload.get(normalize_field_key(field_name), ""))
        normalized[normalize_field_key(field_name)] = str(value).strip() if value is not None else ""
    return normalized


def _normalize_insights_payload(payload: dict[str, Any]) -> dict[str, Any]:
    return {
        "summary": str(payload.get("summary") or "").strip(),
        "cost_optimization": _ensure_string_list(payload.get("cost_optimization")),
        "missing_clauses": _ensure_string_list(payload.get("missing_clauses")),
        "improvement_tips": _ensure_string_list(payload.get("improvement_tips")),
    }


def _find_first_match(text: str, patterns: list[str]) -> str:
    for pattern in patterns:
        match = re.search(pattern, text, flags=re.IGNORECASE)
        if match:
            return match.group(1).strip()
    return ""


def _guess_company_name(lines: list[str]) -> str:
    for line in lines:
        if len(line.split()) <= 8 and not re.search(r"\d", line):
            return line
    return ""


def _extract_generic_field(lines: list[str], field_name: str) -> str:
    aliases = _aliases_for_field(field_name)
    for alias in aliases:
        alias_pattern = re.escape(alias).replace(r"\ ", r"[\s_\-]*")
        pattern = re.compile(rf"(?:{alias_pattern})\s*[:\-]\s*(.+)", flags=re.IGNORECASE)
        for line in lines:
            match = pattern.search(line)
            if match:
                return match.group(1).strip()
    field_tokens = set(normalize_field_key(field_name).split("_"))
    for line in lines:
        normalized_line = normalize_field_key(line)
        if field_tokens and field_tokens.issubset(set(normalized_line.split("_"))):
            return line
    return ""


def _aliases_for_field(field_name: str) -> list[str]:
    normalized = normalize_field_key(field_name)
    aliases = {field_name, normalized.replace("_", " ")}
    if normalized == "service":
        aliases.update({"scope", "scope of work", "description", "purpose"})
    if normalized == "company_name":
        aliases.update({"company", "client", "vendor", "customer"})
    if normalized == "amount":
        aliases.update({"total", "invoice total", "value", "contract value"})
    if normalized == "date":
        aliases.update({"effective date", "invoice date", "work order date"})
    if normalized == "payment_terms":
        aliases.update({"terms", "net terms", "payment"})
    if normalized == "gst_number":
        aliases.update({"gst", "gst no", "gst id", "gstin", "tax id", "tax number"})
    return sorted(aliases)


def _ensure_string_list(value: Any) -> list[str]:
    if isinstance(value, list):
        return [str(item) for item in value]
    return []


def _configured_ai_mode() -> str:
    mode = str(os.getenv("DOCUMINT_AI_MODE", "mock") or "mock").strip().lower()
    return mode if mode in {"mock", "openai"} else "mock"


def _mock_defaults_for_document(
    document_type: str | None,
    sector_key: str | None,
    source_text: str,
) -> dict[str, str]:
    normalized_document_type = str(document_type or "invoice").strip().lower() or "invoice"
    normalized_sector = str(sector_key or "technology").strip().lower() or "technology"
    company_name = _guess_company_name([line.strip() for line in source_text.splitlines() if line.strip()][:4]) or {
        "technology": "Nimbus Labs Pvt Ltd",
        "legal": "Apex Legal Partners LLP",
        "manufacturing": "ForgeWorks Manufacturing Ltd",
        "finance": "Northwind Capital Services",
    }.get(normalized_sector, "DocuMint Demo Company")

    service_by_type = {
        "invoice": "AI workflow integration services",
        "work_order": "Operational rollout and delivery support",
        "mou": "Strategic collaboration and pilot execution",
        "purchase_order": "Infrastructure procurement and deployment",
        "agreement": "Professional services engagement",
        "compliance_document": "Compliance readiness assessment",
    }
    amount_by_sector = {
        "technology": "125000",
        "legal": "85000",
        "manufacturing": "240000",
        "finance": "150000",
    }
    date_value = date.today().isoformat()

    return {
        "company_name": company_name,
        "service": service_by_type.get(normalized_document_type, "Document processing support"),
        "amount": amount_by_sector.get(normalized_sector, "100000"),
        "date": date_value,
        "payment_terms": "",
        "delivery_schedule": "Delivery within 15 business days of approval",
        "jurisdiction": "New Delhi, India",
    }


def generate_chat_messages(
    extracted_data: dict[str, Any],
    validation_errors: list[str],
    document_type: str | None = None,
    sector_key: str | None = None,
    user_query: str | None = None,
    rag_context: str = "",
    raw_text: str = "",
) -> list[str]:
    normalized_data = _normalize_ai_payload(extracted_data)
    effective_document_type = _infer_document_type_for_ai(document_type, sector_key, raw_text, normalized_data)
    issues = _collect_ai_issues(
        extracted_data=normalized_data,
        validation_errors=validation_errors,
        document_type=effective_document_type,
        raw_text=raw_text,
        rag_context=rag_context,
    )

    if user_query:
        return _answer_ai_query(
            user_query=user_query,
            extracted_data=normalized_data,
            document_type=effective_document_type,
            issues=issues,
            rag_context=rag_context,
        )

    messages: list[str] = [
        f"I reviewed the {effective_document_type.replace('_', ' ')} using the extracted fields and retrieved context.",
    ]
    if issues:
        messages.extend(issue["message"] for issue in issues[:4])
        if any(issue["fixable"] for issue in issues):
            messages.append("Use 'Fix with AI' to apply safe defaults and formatting before you generate the DOCX.")
    else:
        messages.append("No immediate validation blockers are visible right now.")
        messages.append("You can still ask about any field, clause, or detected value before generation.")
    return _dedupe_messages(messages)


def auto_fix_extracted_data(
    extracted_data: dict[str, Any],
    errors: list[str],
    document_type: str | None = None,
    sector_key: str | None = None,
    rag_context: str = "",
    raw_text: str = "",
) -> tuple[dict[str, Any], list[str], list[str]]:
    fixed_data = _normalize_ai_payload(extracted_data)
    effective_document_type = _infer_document_type_for_ai(document_type, sector_key, raw_text, fixed_data)
    defaults = _mock_defaults_for_document(effective_document_type, sector_key, raw_text or rag_context)
    issues = _collect_ai_issues(
        extracted_data=fixed_data,
        validation_errors=errors,
        document_type=effective_document_type,
        raw_text=raw_text,
        rag_context=rag_context,
    )

    changes: list[str] = []
    applied_fields: list[str] = []

    def apply_change(field_key: str, next_value: str, message: str) -> None:
        previous_value = str(fixed_data.get(field_key) or "").strip()
        if previous_value == next_value:
            return
        fixed_data[field_key] = next_value
        if field_key not in applied_fields:
            applied_fields.append(field_key)
        if message not in changes:
            changes.append(message)

    for issue in issues:
        field_key = issue["field"]
        current_value = str(fixed_data.get(field_key) or "").strip()

        if field_key == "payment_terms" and not current_value:
            apply_change("payment_terms", "Net 30 days", "Added default payment terms: Net 30 days.")
            continue

        if field_key == "gst_number" and not current_value:
            apply_change("gst_number", "GST-AUTO-PLACEHOLDER", "Added GST placeholder for follow-up validation.")
            continue

        if field_key == "amount":
            normalized_amount = _normalize_amount_value(current_value)
            if normalized_amount:
                if normalized_amount != current_value:
                    apply_change("amount", normalized_amount, "Formatted amount correctly.")
            else:
                apply_change("amount", _normalize_amount_value(defaults.get("amount", "")) or "150000.00", "Formatted amount correctly.")
            continue

        if field_key == "date" and not current_value:
            apply_change("date", date.today().isoformat(), "Set the document date to today's ISO format.")
            continue

        if field_key == "company_name" and not current_value:
            apply_change("company_name", defaults.get("company_name", "Apex Demo Solutions"), "Added a company name placeholder.")
            continue

        if field_key == "service" and not current_value:
            apply_change("service", defaults.get("service", "Document processing support"), "Added a service description placeholder.")
            continue

        if field_key in {"delivery_schedule", "jurisdiction", "compliance_standard"} and not current_value:
            apply_change(
                field_key,
                defaults.get(field_key, f"Auto-generated placeholder for {_humanize_field_name(field_key)}"),
                f"Filled {_humanize_field_name(field_key)} with a safe placeholder.",
            )
            continue

        if not current_value and field_key:
            apply_change(field_key, f"Auto-generated placeholder for {_humanize_field_name(field_key)}", f"Filled {_humanize_field_name(field_key)}.")

    if not changes and not str(fixed_data.get("payment_terms") or "").strip() and effective_document_type in {"invoice", "purchase_order", "agreement"}:
        apply_change("payment_terms", "Net 30 days", "Added default payment terms: Net 30 days.")

    if not changes and not str(fixed_data.get("gst_number") or "").strip() and effective_document_type == "invoice":
        apply_change("gst_number", "GST-AUTO-PLACEHOLDER", "Added GST placeholder for follow-up validation.")

    return fixed_data, changes, applied_fields


def _normalize_ai_payload(extracted_data: dict[str, Any]) -> dict[str, str]:
    normalized_payload: dict[str, str] = {}
    for key, value in extracted_data.items():
        normalized_key = normalize_field_key(str(key))
        if normalized_key:
            normalized_payload[normalized_key] = str(value or "").strip()
    return normalized_payload


def _infer_document_type_for_ai(
    document_type: str | None,
    sector_key: str | None,
    raw_text: str,
    extracted_data: dict[str, Any],
) -> str:
    normalized_document_type = str(document_type or "").strip().lower()
    if normalized_document_type:
        return normalized_document_type

    normalized_text = raw_text.lower()
    if "purchase order" in normalized_text:
        return "purchase_order"
    if "work order" in normalized_text:
        return "work_order"
    if "memorandum of understanding" in normalized_text or "\nmou" in normalized_text:
        return "mou"
    if "agreement" in normalized_text or extracted_data.get("jurisdiction"):
        return "agreement"
    if extracted_data.get("compliance_standard"):
        return "compliance_document"
    if sector_key == "finance" or extracted_data.get("payment_terms") or extracted_data.get("amount"):
        return "invoice"
    return "document"


def _collect_ai_issues(
    extracted_data: dict[str, Any],
    validation_errors: list[str],
    document_type: str,
    raw_text: str,
    rag_context: str,
) -> list[dict[str, Any]]:
    issues: list[dict[str, Any]] = []
    seen_fields: set[str] = set()
    combined_text = f"{raw_text}\n{rag_context}".lower()

    def add_issue(field_key: str, message: str, fixable: bool = True) -> None:
        normalized_field = normalize_field_key(field_key) if field_key else message.lower()
        if normalized_field in seen_fields:
            return
        seen_fields.add(normalized_field)
        issues.append({"field": normalize_field_key(field_key) if field_key else "", "message": message, "fixable": fixable})

    for issue_text in [str(item).strip() for item in validation_errors if str(item).strip()]:
        normalized_issue = issue_text.lower()
        field_key = _extract_field_from_issue(issue_text)

        if "payment terms" in normalized_issue:
            add_issue("payment_terms", "It looks like 'Payment Terms' are missing.")
            continue
        if "gst" in normalized_issue or "tax" in normalized_issue:
            add_issue("gst_number", "GST number is not detected.")
            continue
        if "amount" in normalized_issue and any(token in normalized_issue for token in {"unclear", "numeric", "format", "interpreted"}):
            add_issue("amount", "Amount format is unclear.")
            continue
        if "date" in normalized_issue and any(token in normalized_issue for token in {"non-standard", "format"}):
            add_issue("date", "The date format should be normalized before generation.")
            continue
        if field_key and "could not be confidently matched" in normalized_issue:
            add_issue(field_key, f"I found a low-confidence match for '{_humanize_field_name(field_key)}'.", fixable=False)
            continue
        if field_key and any(token in normalized_issue for token in {"missing", "not found", "not detected", "unclear"}):
            add_issue(field_key, f"It looks like '{_humanize_field_name(field_key)}' is missing.")
            continue
        add_issue("", f"Validation note: {issue_text}", fixable=False)

    if document_type in {"invoice", "purchase_order", "agreement"} and not extracted_data.get("payment_terms"):
        add_issue("payment_terms", "It looks like 'Payment Terms' are missing.")
    if document_type == "invoice" and not extracted_data.get("gst_number") and "gst" not in combined_text and "tax" not in combined_text:
        add_issue("gst_number", "GST number is not detected.")
    if extracted_data.get("amount") and not _normalize_amount_value(extracted_data.get("amount", "")):
        add_issue("amount", "Amount format is unclear.")

    return issues


def _answer_ai_query(
    user_query: str,
    extracted_data: dict[str, Any],
    document_type: str,
    issues: list[dict[str, Any]],
    rag_context: str,
) -> list[str]:
    normalized_query = user_query.strip().lower()
    if not normalized_query:
        return ["Ask me about missing fields, extracted values, or what 'Fix with AI' will update."]

    if any(token in normalized_query for token in {"missing", "issue", "problem", "error"}):
        if issues:
            return _dedupe_messages([issue["message"] for issue in issues[:4]])
        return ["I do not see any active validation issues in the current extraction."]

    for field_key in ["payment_terms", "gst_number", "amount", "company_name", "service", "date"]:
        if any(token in normalized_query for token in field_key.split("_")):
            value = str(extracted_data.get(field_key) or "").strip()
            if value:
                return [f"{_humanize_field_name(field_key)} is currently set to '{value}'."]
            if field_key == "gst_number":
                return ["GST number is not detected right now. 'Fix with AI' can add a placeholder for review."]
            if field_key == "payment_terms":
                return ["Payment Terms are currently missing. 'Fix with AI' can fill them with 'Net 30 days'."]
            return [f"{_humanize_field_name(field_key)} is currently missing from the extracted data."]

    if "fix" in normalized_query or "auto" in normalized_query:
        if issues:
            return ["'Fix with AI' will apply safe defaults, normalize formatting, and keep the updated values ready for generation."]
        return ["There are no obvious issues to auto-fix right now, but I can still explain the extracted fields."]

    context_hint = "I also checked the retrieved document context." if rag_context.strip() else "I checked the extracted fields only."
    return [
        f"The current {document_type.replace('_', ' ')} extraction looks ready for review. {context_hint}",
        "Ask about a specific field if you want a more focused answer.",
    ]


def _extract_field_from_issue(issue_text: str) -> str:
    normalized_issue = normalize_field_key(issue_text)
    for field_name in DEFAULT_EXTRACTION_FIELDS + ["gst_number"]:
        normalized_field = normalize_field_key(field_name)
        if normalized_field and normalized_field in normalized_issue:
            return normalized_field
    match = re.match(r"([a-zA-Z0-9_ ]+?)\s+(?:is|are|could|was|were)\b", issue_text.strip(), flags=re.IGNORECASE)
    if match:
        return normalize_field_key(match.group(1))
    return ""


def _humanize_field_name(field_key: str) -> str:
    return normalize_field_key(field_key).replace("_", " ").title()


def _normalize_amount_value(value: str) -> str:
    cleaned = re.sub(r"[^\d.]", "", str(value or ""))
    if cleaned.count(".") > 1 or not cleaned:
        return ""
    try:
        numeric_value = float(cleaned)
    except ValueError:
        return ""
    return f"{numeric_value:.2f}"


def _dedupe_messages(messages: list[str]) -> list[str]:
    unique_messages: list[str] = []
    for message in messages:
        normalized_message = str(message).strip()
        if normalized_message and normalized_message not in unique_messages:
            unique_messages.append(normalized_message)
    return unique_messages
