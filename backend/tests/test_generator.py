from __future__ import annotations

from docx import Document


def test_template_filling_generates_docx_with_dynamic_placeholders(backend_env) -> None:
    template = backend_env.template_service.get_template_for_generation("invoice")
    extracted_data = {
        "company_name": "Northwind Labs",
        "amount": "$4500.00",
        "service": "Managed cloud support",
        "date": "2026-04-08",
        "payment_terms": "Net 30",
    }
    field_mapping = backend_env.template_service.build_field_mapping(
        extracted_data=extracted_data,
        placeholders=template["placeholders"],
    )

    generated = backend_env.generator.generate_docx(
        document_type="invoice",
        document_id=99,
        version_number=2,
        template_id=template["id"],
        field_mapping=field_mapping,
    )

    document = Document(generated["generated_path"])
    combined_text = "\n".join(paragraph.text for paragraph in document.paragraphs)

    assert "Northwind Labs" in combined_text
    assert "Managed cloud support" in combined_text
    assert "Net 30" in combined_text
