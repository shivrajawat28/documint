from __future__ import annotations

from pathlib import Path

from docx import Document
from PIL import Image


def test_full_flow_with_template_management_workflow_and_rollback(client, backend_env) -> None:
    admin_signup = client.post(
        "/signup",
        json={
            "full_name": "Admin User",
            "email": "admin@example.com",
            "password": "DocuMint@123",
        },
    )
    assert admin_signup.status_code == 200
    assert admin_signup.json()["data"]["user"]["role"] == "admin"
    admin_token = admin_signup.json()["data"]["access_token"]
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    user_signup = client.post(
        "/signup",
        json={
            "full_name": "End User",
            "email": "user@example.com",
            "password": "DocuMint@123",
        },
    )
    assert user_signup.status_code == 200
    user_token = user_signup.json()["data"]["access_token"]
    user_headers = {"Authorization": f"Bearer {user_token}"}

    temp_root = Path(backend_env.temp_root)
    template_path = temp_root / "enterprise_invoice.docx"
    template_doc = Document()
    template_doc.add_heading("Enterprise Invoice", level=0)
    template_doc.add_paragraph("Client Name: {{company_name}}")
    template_doc.add_paragraph("Amount Due: {{amount}}")
    template_doc.add_paragraph("Service Window: {{service}}")
    template_doc.add_paragraph("Billing Date: {{date}}")
    template_doc.add_paragraph("Terms: {{payment_terms}}")
    template_doc.save(template_path)

    with template_path.open("rb") as handle:
        template_upload = client.post(
            "/admin/templates/upload",
            headers=admin_headers,
            files={"file": ("enterprise_invoice.docx", handle, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
            data={"document_type": "invoice", "name": "Enterprise Invoice"},
        )
    assert template_upload.status_code == 200
    template_id = template_upload.json()["data"]["template_id"]

    source_path = temp_root / "source_invoice.docx"
    source_doc = Document()
    source_doc.add_paragraph("Company: Northwind Labs")
    source_doc.add_paragraph("Service: Managed cloud support")
    source_doc.add_paragraph("Date: 2026-04-08")
    source_doc.add_paragraph("Amount: $4500.00")
    source_doc.add_paragraph("Payment Terms: Net 30")
    source_doc.save(source_path)

    with source_path.open("rb") as handle:
        upload_response = client.post(
            "/upload",
            headers=user_headers,
            files={"file": ("source_invoice.docx", handle, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
            data={"document_type": "invoice", "template_id": str(template_id)},
        )
    assert upload_response.status_code == 200
    assert upload_response.json()["data"]["processing_status"] == "queued"
    doc_id = upload_response.json()["data"]["doc_id"]

    workflow_response = client.get(f"/workflow/{doc_id}", headers=user_headers)
    assert workflow_response.status_code == 200
    workflow_data = workflow_response.json()["data"]
    assert workflow_data["processing_status"] == "completed"
    assert workflow_data["extracted_data"]["company_name"] == "Northwind Labs"
    assert "improvement_tips" in workflow_data["insights"]

    generate_response = client.post(
        "/generate",
        headers=user_headers,
        json={
            "doc_id": doc_id,
            "document_type": "invoice",
            "template_id": template_id,
            "field_overrides": {"payment_terms": "Net 15"},
            "force_generate": False,
        },
    )
    assert generate_response.status_code == 200
    assert generate_response.json()["data"]["workflow"]["stage"] == "admin_review"

    signature_path = temp_root / "admin_signature.png"
    Image.new("RGBA", (8, 8), (12, 92, 244, 255)).save(signature_path)
    with signature_path.open("rb") as handle:
        signature_response = client.post(
            "/admin/signature",
            headers=admin_headers,
            files={"file": ("admin_signature.png", handle, "image/png")},
        )
    assert signature_response.status_code == 200

    approve_response = client.post(
        "/workflow/approve",
        headers=admin_headers,
        json={"doc_id": doc_id, "notes": "Approved by admin."},
    )
    assert approve_response.status_code == 200
    assert approve_response.json()["data"]["status"] == "approved"

    comment_response = client.post(
        "/workflow/comment",
        headers=admin_headers,
        json={"doc_id": doc_id, "notes": "Finance team verified the generated output."},
    )
    assert comment_response.status_code == 200

    download_response = client.get(f"/download/{doc_id}", headers=user_headers)
    assert download_response.status_code == 200
    assert len(download_response.content) > 0

    versions_response = client.get(f"/documents/{doc_id}/versions", headers=admin_headers)
    assert versions_response.status_code == 200
    version_payload = versions_response.json()["data"]["versions"]
    assert len(version_payload) >= 2
    assert any(version["changes_summary"] for version in version_payload if version["action"] == "generate")

    rollback_response = client.post(
        f"/documents/{doc_id}/rollback",
        headers=admin_headers,
        json={"doc_id": doc_id, "version_number": 1, "notes": "Rollback to extracted baseline."},
    )
    assert rollback_response.status_code == 200
    assert rollback_response.json()["data"]["rolled_back_to_version"] == 1

    delete_template_response = client.delete(f"/admin/templates/{template_id}", headers=admin_headers)
    assert delete_template_response.status_code == 200

    final_workflow = client.get(f"/workflow/{doc_id}", headers=admin_headers)
    assert final_workflow.status_code == 200
    history_actions = [entry["action"] for entry in final_workflow.json()["data"]["workflow_history"]]
    assert "upload" in history_actions
    assert "processed" in history_actions
    assert "generate" in history_actions
    assert "approve" in history_actions
    assert "comment" in history_actions
    assert "rollback" in history_actions


def test_ai_chat_and_auto_fix_flow_updates_document_before_generation(client, backend_env) -> None:
    user_signup = client.post(
        "/signup",
        json={
            "full_name": "Founder User",
            "email": "founder@example.com",
            "password": "DocuMint@123",
        },
    )
    assert user_signup.status_code == 200
    user_token = user_signup.json()["data"]["access_token"]
    user_headers = {"Authorization": f"Bearer {user_token}"}

    temp_root = Path(backend_env.temp_root)
    source_path = temp_root / "ai_fix_invoice.docx"
    source_doc = Document()
    source_doc.add_paragraph("Company: Orbit Labs")
    source_doc.add_paragraph("Service: Document intelligence rollout")
    source_doc.add_paragraph("Date: 2026-04-10")
    source_doc.add_paragraph("Amount: $9900.00")
    source_doc.save(source_path)

    with source_path.open("rb") as handle:
        upload_response = client.post(
            "/upload",
            headers=user_headers,
            files={"file": ("ai_fix_invoice.docx", handle, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
            data={"document_type": "invoice"},
        )
    assert upload_response.status_code == 200
    doc_id = upload_response.json()["data"]["doc_id"]

    workflow_response = client.get(f"/workflow/{doc_id}", headers=user_headers)
    assert workflow_response.status_code == 200
    workflow_data = workflow_response.json()["data"]
    validation_issues = workflow_data["validation"]["errors"] + workflow_data["validation"]["warnings"]
    assert any("payment terms" in issue.lower() for issue in validation_issues)
    assert any("gst" in issue.lower() for issue in validation_issues)

    chat_response = client.post(
        "/ai/chat",
        headers=user_headers,
        json={
            "doc_id": doc_id,
            "document_type": "invoice",
            "extracted_data": workflow_data["extracted_data"],
            "validation_errors": validation_issues,
        },
    )
    assert chat_response.status_code == 200
    chat_messages = chat_response.json()["data"]["messages"]
    assert any("Payment Terms" in message for message in chat_messages)
    assert any("GST number is not detected" in message for message in chat_messages)

    auto_fix_response = client.post(
        "/ai/auto-fix",
        headers=user_headers,
        json={
            "doc_id": doc_id,
            "document_type": "invoice",
            "extracted_data": workflow_data["extracted_data"],
            "errors": validation_issues,
        },
    )
    assert auto_fix_response.status_code == 200
    auto_fix_payload = auto_fix_response.json()["data"]
    assert auto_fix_payload["fixed_data"]["payment_terms"] == "Net 30 days"
    assert auto_fix_payload["fixed_data"]["gst_number"] == "GST-AUTO-PLACEHOLDER"
    assert "payment_terms" in auto_fix_payload["applied_fields"]
    assert "gst_number" in auto_fix_payload["applied_fields"]

    refreshed_workflow = client.get(f"/workflow/{doc_id}", headers=user_headers)
    assert refreshed_workflow.status_code == 200
    refreshed_data = refreshed_workflow.json()["data"]
    assert refreshed_data["extracted_data"]["payment_terms"] == "Net 30 days"
    assert refreshed_data["extracted_data"]["gst_number"] == "GST-AUTO-PLACEHOLDER"

    generate_response = client.post(
        "/generate",
        headers=user_headers,
        json={
            "doc_id": doc_id,
            "document_type": "invoice",
            "field_overrides": {},
            "force_generate": False,
        },
    )
    assert generate_response.status_code == 200
    generated_validation = generate_response.json()["data"]["validation"]
    generated_issues = generated_validation["errors"] + generated_validation["warnings"]
    assert not any("payment terms" in issue.lower() for issue in generated_issues)
    assert not any("gst" in issue.lower() for issue in generated_issues)
