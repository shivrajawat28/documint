from __future__ import annotations


def test_rag_retrieval_filters_by_document_type(backend_env) -> None:
    backend_env.rag_service.sync_vector_store()

    results = backend_env.rag_service.retrieve_context(
        query="invoice amount due payment terms net 30",
        preferred_document_type="invoice",
        top_k=2,
    )

    assert results
    assert len(results) <= 2
    assert all(item["metadata"]["document_type"] == "invoice" for item in results)
    assert all("template_id" in item["metadata"] for item in results)


def test_rag_sync_skips_reference_assets(backend_env) -> None:
    backend_env.db.create_template(
        name="Invoice Reference Asset",
        document_type="invoice",
        sector_key="technology",
        original_filename="invoice_reference.png",
        stored_filename="invoice_reference.png",
        storage_path=str(backend_env.temp_root / "invoice_reference.png"),
        placeholders=[],
        metadata={"file_extension": ".png", "reference_asset": True},
        created_by=None,
        activate=True,
    )

    backend_env.rag_service.sync_vector_store()

    results = backend_env.rag_service.retrieve_context(
        query="invoice amount due payment terms net 30",
        preferred_document_type="invoice",
        top_k=5,
    )

    assert results
    assert all(item["metadata"].get("label") != "Invoice Reference Asset" for item in results)


def test_rag_sync_skips_missing_template_files(backend_env) -> None:
    backend_env.db.create_template(
        name="Missing Invoice Template",
        document_type="invoice",
        sector_key="technology",
        original_filename="missing_invoice.docx",
        stored_filename="missing_invoice.docx",
        storage_path=str(backend_env.temp_root / "missing_invoice.docx"),
        placeholders=["company_name"],
        metadata={"file_extension": ".docx"},
        created_by=None,
        activate=True,
    )

    backend_env.rag_service.sync_vector_store()

    results = backend_env.rag_service.retrieve_context(
        query="invoice amount due payment terms net 30",
        preferred_document_type="invoice",
        top_k=5,
    )

    assert results
    assert all(item["metadata"].get("label") != "Missing Invoice Template" for item in results)
