from __future__ import annotations

import hashlib
import json
import math
import os
from pathlib import Path
import re
from typing import Any

from backend.database.db import list_documents_for_rag, list_templates
from backend.services.extraction import extract_text
from backend.utils.logging_utils import get_logger, log_event
from backend.utils.file_handler import VECTOR_STORE_DIR, ensure_runtime_directories

try:
    from langchain_community.vectorstores import FAISS
    from langchain_core.documents import Document
    from langchain_core.embeddings import Embeddings
    from langchain_text_splitters import RecursiveCharacterTextSplitter
except ImportError:  # pragma: no cover - dependency driven
    FAISS = None
    Document = None
    Embeddings = object
    RecursiveCharacterTextSplitter = None

try:
    from langchain_openai import OpenAIEmbeddings
except ImportError:  # pragma: no cover - dependency driven
    OpenAIEmbeddings = None


STORE_PATH = VECTOR_STORE_DIR / "documint_knowledge"
MANIFEST_PATH = VECTOR_STORE_DIR / "documint_knowledge.json"
logger = get_logger(__name__)


class DeterministicEmbeddings(Embeddings):  # type: ignore[misc]
    def __init__(self, dimension: int = 128) -> None:
        self.dimension = dimension

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [self._embed(text) for text in texts]

    def embed_query(self, text: str) -> list[float]:
        return self._embed(text)

    def _embed(self, text: str) -> list[float]:
        vector = [0.0] * self.dimension
        tokens = re.findall(r"[a-zA-Z0-9]+", text.lower())
        if not tokens:
            return vector
        for token in tokens:
            digest = hashlib.sha256(token.encode("utf-8")).digest()
            index = digest[0] % self.dimension
            weight = (digest[1] / 255.0) + 0.1
            sign = -1.0 if digest[2] % 2 else 1.0
            vector[index] += sign * weight
        norm = math.sqrt(sum(value * value for value in vector)) or 1.0
        return [value / norm for value in vector]


def sync_vector_store() -> None:
    ensure_runtime_directories()
    source_documents = _build_chunked_documents()
    if not source_documents:
        return
    if FAISS is not None and Document is not None:
        try:
            vector_store = FAISS.from_documents(source_documents, _get_embeddings_backend())
            vector_store.save_local(str(STORE_PATH))
            _write_manifest(source_documents)
            return
        except Exception as exc:  # noqa: BLE001
            log_event(logger, "rag_vector_store_fallback", error=str(exc))
            pass
    _write_manifest(source_documents)


def retrieve_context(
    query: str,
    preferred_document_type: str | None = None,
    sector_key: str | None = None,
    template_id: int | None = None,
    top_k: int = 4,
) -> list[dict[str, Any]]:
    ensure_runtime_directories()
    if not MANIFEST_PATH.exists():
        sync_vector_store()
    if FAISS is not None and STORE_PATH.exists():
        try:
            vector_store = FAISS.load_local(
                str(STORE_PATH),
                _get_embeddings_backend(),
                allow_dangerous_deserialization=True,
            )
            results = vector_store.similarity_search(query, k=max(top_k * 4, top_k))
            serialized = [_serialize_langchain_document(item) for item in results]
            return _filter_and_rank(serialized, preferred_document_type, sector_key, template_id, top_k, query)
        except Exception as exc:  # noqa: BLE001
            log_event(logger, "rag_similarity_fallback", error=str(exc))
            pass
    return _fallback_retrieve(query, preferred_document_type, sector_key, template_id, top_k)


def build_retrieval_query(
    raw_text: str,
    extracted_data: dict[str, Any] | None = None,
    document_type: str | None = None,
    sector_key: str | None = None,
    placeholders: list[str] | None = None,
) -> str:
    query_parts: list[str] = []
    if document_type:
        query_parts.append(f"Document type: {document_type}")
    if sector_key:
        query_parts.append(f"Sector: {sector_key}")
    if placeholders:
        query_parts.append("Template placeholders: " + ", ".join(placeholders))
    if extracted_data:
        populated_fields = [
            f"{normalize_key}: {str(value).strip()}"
            for normalize_key, value in extracted_data.items()
            if str(value or "").strip()
        ]
        if populated_fields:
            query_parts.append("Extracted fields: " + " | ".join(populated_fields[:12]))
    query_parts.append(raw_text[:8000])
    return "\n".join(part for part in query_parts if part.strip())


def format_context_for_prompt(context_items: list[dict[str, Any]]) -> str:
    formatted_sections: list[str] = []
    for item in context_items:
        metadata = item.get("metadata", {})
        source = metadata.get("source", "knowledge")
        label = metadata.get("label") or metadata.get("document_type") or source
        formatted_sections.append(
            "\n".join(
                [
                    f"Source: {source}",
                    f"Label: {label}",
                    f"Document Type: {metadata.get('document_type', 'unknown')}",
                    f"Sector: {metadata.get('sector_key', 'unknown')}",
                    f"Template ID: {metadata.get('template_id', 'n/a')}",
                    f"Chunk: {metadata.get('chunk_index', 0)}",
                    f"Content: {item.get('text', '')}",
                ]
            )
        )
    return "\n\n".join(formatted_sections)


def _build_chunked_documents() -> list[Any]:
    if Document is None:
        return []
    splitter = _get_text_splitter()
    source_documents: list[Any] = []
    for template in list_templates(active_only=False):
        template_text = _extract_template_text(template)
        if not template_text.strip():
            continue
        chunks = _split_text(splitter, template_text)
        for chunk_index, chunk in enumerate(chunks):
            source_documents.append(
                Document(
                    page_content=chunk,
                    metadata={
                        "source": "template",
                        "template_id": template["id"],
                        "document_type": template["document_type"],
                        "sector_key": template.get("sector_key"),
                        "sector": template.get("sector_key"),
                        "label": template["name"],
                        "chunk_index": chunk_index,
                        "version": template["version"],
                    },
                )
            )
    for stored_document in list_documents_for_rag(limit=80):
        raw_text = str(stored_document.get("raw_text") or "").strip()
        if not raw_text:
            continue
        chunks = _split_text(splitter, raw_text)
        for chunk_index, chunk in enumerate(chunks):
            source_documents.append(
                Document(
                    page_content=chunk,
                    metadata={
                        "source": "document",
                        "document_id": stored_document["id"],
                        "template_id": stored_document.get("template_id"),
                        "document_type": stored_document.get("document_type") or "unknown",
                        "sector_key": stored_document.get("sector_key"),
                        "sector": stored_document.get("sector_key"),
                        "label": stored_document.get("original_filename", "document"),
                        "chunk_index": chunk_index,
                        "stage": stored_document.get("stage"),
                        "status": stored_document.get("status"),
                    },
                )
            )
    return source_documents


def _extract_template_text(template: dict[str, Any]) -> str:
    template_path = str(template.get("storage_path") or "").strip()
    if not template_path:
        return ""

    resolved_path = Path(template_path)
    metadata = template.get("metadata") or {}
    extension = resolved_path.suffix.lower() or str(metadata.get("file_extension") or "").lower() or ".docx"

    try:
        return extract_text(str(resolved_path), extension)
    except Exception as exc:  # noqa: BLE001
        log_event(
            logger,
            "rag_template_skipped",
            template_id=template.get("id"),
            storage_path=str(resolved_path),
            extension=extension,
            error=str(exc),
        )
        return ""


def _get_text_splitter() -> Any:
    if RecursiveCharacterTextSplitter is not None:
        return RecursiveCharacterTextSplitter(chunk_size=900, chunk_overlap=180, separators=["\n\n", "\n", ". ", " "])
    return None


def _get_embeddings_backend() -> Any:
    if OpenAIEmbeddings is not None and os.getenv("OPENAI_API_KEY"):
        return OpenAIEmbeddings(
            api_key=os.getenv("OPENAI_API_KEY"),
            model=os.getenv("OPENAI_EMBEDDING_MODEL", "text-embedding-3-small"),
        )
    return DeterministicEmbeddings()


def _split_text(splitter: Any, text: str) -> list[str]:
    normalized_text = text.strip()
    if not normalized_text:
        return []
    if splitter is None:
        return [normalized_text[i : i + 600] for i in range(0, len(normalized_text), 480)]
    return [chunk.strip() for chunk in splitter.split_text(normalized_text) if chunk.strip()]


def _write_manifest(documents: list[Any]) -> None:
    manifest = [
        {
            "text": getattr(item, "page_content", ""),
            "metadata": getattr(item, "metadata", {}),
        }
        for item in documents
    ]
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2), encoding="utf-8")


def _filter_and_rank(
    items: list[dict[str, Any]],
    preferred_document_type: str | None,
    sector_key: str | None,
    template_id: int | None,
    top_k: int,
    query: str,
) -> list[dict[str, Any]]:
    filtered = _apply_metadata_filter(items, preferred_document_type, sector_key, template_id)
    if not filtered:
        filtered = items
    query_tokens = set(re.findall(r"[a-zA-Z0-9]+", query.lower()))
    ranked: list[tuple[int, dict[str, Any]]] = []
    for item in filtered:
        item_tokens = set(re.findall(r"[a-zA-Z0-9]+", item.get("text", "").lower()))
        score = len(query_tokens & item_tokens)
        ranked.append((score, item))
    ranked.sort(key=lambda entry: entry[0], reverse=True)
    ranked_items = [item for _, item in ranked]
    deduped: list[dict[str, Any]] = []
    seen_keys: set[tuple[Any, ...]] = set()
    for item in ranked_items:
        metadata = item.get("metadata", {})
        dedupe_key = (
            metadata.get("source"),
            metadata.get("template_id"),
            metadata.get("document_id"),
            metadata.get("chunk_index"),
        )
        if dedupe_key in seen_keys:
            continue
        seen_keys.add(dedupe_key)
        deduped.append(item)
        if len(deduped) >= top_k:
            break
    return deduped


def _apply_metadata_filter(
    items: list[dict[str, Any]],
    preferred_document_type: str | None,
    sector_key: str | None,
    template_id: int | None,
) -> list[dict[str, Any]]:
    filtered = items
    if preferred_document_type:
        filtered = [
            item
            for item in filtered
            if item.get("metadata", {}).get("document_type") == preferred_document_type
        ]
    if template_id is not None:
        filtered = [
            item for item in filtered if item.get("metadata", {}).get("template_id") == template_id
        ]
    if sector_key:
        sector_matches = [
            item for item in filtered if item.get("metadata", {}).get("sector_key") == sector_key
        ]
        if sector_matches:
            filtered = sector_matches
    return filtered


def _fallback_retrieve(
    query: str,
    preferred_document_type: str | None,
    sector_key: str | None,
    template_id: int | None,
    top_k: int,
) -> list[dict[str, Any]]:
    if not MANIFEST_PATH.exists():
        return []
    try:
        manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return []
    return _filter_and_rank(manifest, preferred_document_type, sector_key, template_id, top_k, query)


def _serialize_langchain_document(document: Any) -> dict[str, Any]:
    return {
        "text": getattr(document, "page_content", ""),
        "metadata": getattr(document, "metadata", {}),
    }
