from __future__ import annotations

from typing import Any

from backend.database.db import (
    complete_document_processing,
    fail_document_processing,
    get_document_by_id,
    set_document_processing_status,
)
from backend.services.ai_service import extract_data, generate_ai_insights
from backend.services.extraction import extract_text
from backend.services.rag_service import build_retrieval_query, format_context_for_prompt, retrieve_context, sync_vector_store
from backend.services.template_service import (
    build_field_mapping,
    get_required_fields,
    get_target_fields,
    get_template_for_generation,
)
from backend.services.validation import validate_extracted_data
from backend.utils.logging_utils import get_logger, log_event


logger = get_logger(__name__)


def process_uploaded_document(document_id: int) -> None:
    document = get_document_by_id(document_id)
    if not document:
        log_event(logger, "processing_skipped_missing_document", document_id=document_id)
        return
    try:
        set_document_processing_status(document_id, "processing")
        template = _resolve_template(document)
        target_fields = get_target_fields(
            document_type=document.get("document_type"),
            template_id=template.get("id") if template else None,
            sector_key=document.get("sector_key"),
        )
        required_fields = get_required_fields(
            document_type=document.get("document_type"),
            template_id=template.get("id") if template else None,
            sector_key=document.get("sector_key"),
        )
        raw_text = extract_text(document["storage_path"], f".{document['file_type']}")
        placeholders = template.get("placeholders", []) if template else target_fields
        retrieval_query = build_retrieval_query(
            raw_text=raw_text,
            document_type=document.get("document_type"),
            sector_key=document.get("sector_key"),
            placeholders=placeholders,
        )
        context_items = retrieve_context(
            query=retrieval_query,
            preferred_document_type=document.get("document_type"),
            sector_key=document.get("sector_key"),
            template_id=template.get("id") if template else None,
            top_k=5,
        )
        rag_context = format_context_for_prompt(context_items)
        extracted_data = extract_data(
            text=raw_text,
            context=rag_context,
            target_fields=target_fields,
            document_type=document.get("document_type"),
            sector_key=document.get("sector_key"),
        )
        field_mapping = build_field_mapping(extracted_data, placeholders)
        validation = validate_extracted_data(
            extracted_data=extracted_data,
            raw_text=raw_text,
            document_type=document.get("document_type"),
            sector_key=document.get("sector_key"),
            required_fields=required_fields,
            field_mapping=field_mapping,
            rag_context=rag_context,
        )
        insights = generate_ai_insights(
            raw_text=raw_text,
            extracted_data=extracted_data,
            document_type=document.get("document_type"),
            sector_key=document.get("sector_key"),
            validation=validation,
            context=rag_context,
        )
        complete_document_processing(
            document_id=document_id,
            raw_text=raw_text,
            rag_context=context_items,
            extracted_data=extracted_data,
            insights=insights,
            validation=validation,
            field_mapping=field_mapping,
            template_id=template.get("id") if template else None,
        )
        sync_vector_store()
        log_event(
            logger,
            "document_processed",
            document_id=document_id,
            document_type=document.get("document_type"),
            template_id=template.get("id") if template else None,
        )
    except Exception as exc:  # noqa: BLE001
        fail_document_processing(document_id, str(exc))
        log_event(logger, "document_processing_failed", document_id=document_id, error=str(exc))


def _resolve_template(document: dict[str, Any]) -> dict[str, Any] | None:
    document_type = document.get("document_type")
    template_id = document.get("template_id")
    if not document_type and not template_id:
        return None
    try:
        return get_template_for_generation(
            document_type=document_type or "invoice",
            template_id=template_id,
            sector_key=document.get("sector_key"),
        )
    except Exception:  # noqa: BLE001
        return None
