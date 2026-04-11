from __future__ import annotations

from typing import Any


SECTOR_DEFINITIONS: dict[str, dict[str, str]] = {
    "technology": {
        "key": "technology",
        "label": "Technology",
        "code": "TECH",
        "description": "SaaS, AI, product, and startup operating documents.",
    },
    "legal": {
        "key": "legal",
        "label": "Legal",
        "code": "LEGAL",
        "description": "Agreements, MoUs, compliance packets, and legal reviews.",
    },
    "manufacturing": {
        "key": "manufacturing",
        "label": "Manufacturing",
        "code": "MFG",
        "description": "Work orders, procurement flows, QA checklists, and vendor docs.",
    },
    "finance": {
        "key": "finance",
        "label": "Finance",
        "code": "FIN",
        "description": "Invoices, statements, audit packs, and payment schedules.",
    },
}

DOCUMENT_TYPE_DEFINITIONS: dict[str, dict[str, Any]] = {
    "invoice": {
        "label": "Invoice",
        "code": "INV",
        "default_sector": "finance",
    },
    "mou": {
        "label": "MoU",
        "code": "MOU",
        "default_sector": "legal",
    },
    "work_order": {
        "label": "Work Order",
        "code": "WO",
        "default_sector": "manufacturing",
    },
    "purchase_order": {
        "label": "Purchase Order",
        "code": "PO",
        "default_sector": "manufacturing",
    },
    "agreement": {
        "label": "Agreement",
        "code": "AGR",
        "default_sector": "legal",
    },
    "compliance_document": {
        "label": "Compliance Document",
        "code": "CMP",
        "default_sector": "technology",
    },
}

ROLE_LABELS = {
    "user": "Startup Founder",
    "mentor": "Mentor",
    "admin": "Administrator",
}


def get_sector(sector_key: str | None) -> dict[str, str]:
    if sector_key and sector_key in SECTOR_DEFINITIONS:
        return SECTOR_DEFINITIONS[sector_key]
    return SECTOR_DEFINITIONS["technology"]


def get_document_type(document_type: str | None) -> dict[str, Any]:
    if document_type and document_type in DOCUMENT_TYPE_DEFINITIONS:
        return DOCUMENT_TYPE_DEFINITIONS[document_type]
    return DOCUMENT_TYPE_DEFINITIONS["invoice"]


def infer_sector_from_document_type(document_type: str | None) -> dict[str, str]:
    definition = get_document_type(document_type)
    return get_sector(definition["default_sector"])
