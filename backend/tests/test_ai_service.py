from __future__ import annotations


def test_ai_extraction_mock_extracts_expected_fields(backend_env) -> None:
    sample_text = """
    Company: Northwind Labs
    Service: Managed cloud support
    Date: 2026-04-08
    Amount: $4500.00
    Payment Terms: Net 30
    """
    result = backend_env.ai_service.extract_data(
        text=sample_text,
        context="",
        target_fields=["company_name", "amount", "service", "date", "payment_terms"],
        document_type="invoice",
    )

    assert result["company_name"] == "Northwind Labs"
    assert result["service"] == "Managed cloud support"
    assert result["date"] == "2026-04-08"
    assert result["amount"] == "$4500.00"
    assert "net 30" in result["payment_terms"].lower()


def test_ai_chat_and_auto_fix_mock_cover_missing_invoice_fields(backend_env) -> None:
    extracted = {
        "company_name": "Northwind Labs",
        "service": "Managed cloud support",
        "date": "2026-04-08",
        "amount": "$4500.00",
        "payment_terms": "",
        "gst_number": "",
    }
    validation_issues = [
        "payment terms are missing or unclear.",
        "GST number is not detected.",
    ]

    messages = backend_env.ai_service.generate_chat_messages(
        extracted_data=extracted,
        validation_errors=validation_issues,
        document_type="invoice",
        sector_key="finance",
        raw_text="Company: Northwind Labs\nAmount: $4500.00",
    )
    assert any("Payment Terms" in message for message in messages)
    assert any("GST number is not detected" in message for message in messages)

    fixed_data, changes, applied_fields = backend_env.ai_service.auto_fix_extracted_data(
        extracted_data=extracted,
        errors=validation_issues,
        document_type="invoice",
        sector_key="finance",
        raw_text="Company: Northwind Labs\nAmount: $4500.00",
    )
    assert fixed_data["payment_terms"] == "Net 30 days"
    assert fixed_data["gst_number"] == "GST-AUTO-PLACEHOLDER"
    assert "payment_terms" in applied_fields
    assert "gst_number" in applied_fields
    assert any("payment terms" in change.lower() for change in changes)
