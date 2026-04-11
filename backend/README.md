# DocuMint Backend

Production-oriented FastAPI backend for DocuMint, an AI-powered document automation platform.

## What’s included

- JWT authentication with role support (`user`, `mentor`, `admin`)
- Admin-managed DOCX templates with placeholder extraction
- Background upload processing using `BackgroundTasks`
- AI extraction with OpenAI support and a mock fallback
- Advanced RAG with LangChain text splitting and FAISS storage
- Dynamic field mapping between extracted fields and template placeholders
- Hybrid validation: rule-based plus AI-assisted review
- Workflow actions for update, approve, reject, comments, and rollback
- Document version history with change summaries and rollback support
- AI suggestions for cost optimization, missing clauses, and improvement tips
- Structured request/error logging
- Unit and integration tests

## Project structure

```text
backend/
├── main.py
├── routes/
│   ├── admin.py
│   ├── auth.py
│   ├── download.py
│   ├── generate.py
│   ├── upload.py
│   └── workflow.py
├── services/
│   ├── ai_service.py
│   ├── extraction.py
│   ├── generator.py
│   ├── processing_service.py
│   ├── rag_service.py
│   ├── template_service.py
│   ├── validation.py
│   └── workflow_service.py
├── models/
│   ├── document.py
│   └── user.py
├── database/
│   └── db.py
├── templates/
│   ├── invoice.docx
│   ├── mou.docx
│   └── work_order.docx
├── tests/
│   ├── conftest.py
│   ├── test_ai_service.py
│   ├── test_generator.py
│   ├── test_integration.py
│   └── test_rag_service.py
├── utils/
│   ├── auth_utils.py
│   ├── file_handler.py
│   ├── logging_utils.py
│   └── response.py
└── requirements.txt
```

## Local run

1. Create and activate a virtual environment.

```bash
python3 -m venv .venv
source .venv/bin/activate
```

2. Install dependencies.

```bash
pip install -r backend/requirements.txt
```

3. Configure environment variables.

```bash
cp .env.example .env
export OPENAI_API_KEY="your-openai-key"
export DOCUMINT_JWT_SECRET="replace-with-a-long-secret"
```

4. Start the API.

```bash
uvicorn backend.main:app --reload
```

5. Open Swagger.

```text
http://127.0.0.1:8000/docs
```

## Tests

Run the full backend test suite:

```bash
pytest backend/tests -q
```

## Core API flow

1. `POST /signup`
2. `POST /login`
3. `POST /admin/templates/upload` (admin)
4. `GET /admin/templates` (admin)
5. `POST /upload`
6. `GET /workflow/{doc_id}`
7. `POST /generate`
8. `POST /workflow/comment` (mentor/admin)
9. `POST /workflow/approve` or `POST /workflow/reject` (admin)
10. `GET /documents/{doc_id}/versions`
11. `POST /documents/{doc_id}/rollback` (admin)
12. `GET /download/{doc_id}`

## Endpoint examples

### Signup

```bash
curl -X POST http://127.0.0.1:8000/signup \
  -H "Content-Type: application/json" \
  -d '{
    "full_name": "Ava Patel",
    "email": "ava@documint.ai",
    "password": "DocuMint@123"
  }'
```

Example response:

```json
{
  "success": true,
  "data": {
    "access_token": "<jwt>",
    "token_type": "bearer",
    "user": {
      "id": 1,
      "full_name": "Ava Patel",
      "email": "ava@documint.ai",
      "role": "admin",
      "created_at": "2026-04-10T12:00:00+00:00"
    }
  },
  "errors": [],
  "message": "Signup completed successfully."
}
```

### Login

```bash
curl -X POST http://127.0.0.1:8000/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "ava@documint.ai",
    "password": "DocuMint@123"
  }'
```

### Upload template as admin

```bash
curl -X POST http://127.0.0.1:8000/admin/templates/upload \
  -H "Authorization: Bearer <admin-jwt>" \
  -F "document_type=invoice" \
  -F "name=Enterprise Invoice" \
  -F "file=@/absolute/path/to/enterprise-invoice.docx"
```

Example response:

```json
{
  "success": true,
  "data": {
    "template_id": 4,
    "name": "Enterprise Invoice",
    "document_type": "invoice",
    "version": 1,
    "placeholders": [
      "company_name",
      "amount",
      "service",
      "date",
      "payment_terms"
    ],
    "is_active": true
  },
  "errors": [],
  "message": "Template uploaded and activated successfully."
}
```

### List templates as admin

```bash
curl http://127.0.0.1:8000/admin/templates?document_type=invoice \
  -H "Authorization: Bearer <admin-jwt>"
```

### Upload a source document

The upload request is non-blocking. It returns immediately with a queued processing state, then the background processor extracts text, runs RAG retrieval, performs AI extraction, and stores validation results.

```bash
curl -X POST http://127.0.0.1:8000/upload \
  -H "Authorization: Bearer <jwt>" \
  -F "document_type=invoice" \
  -F "template_id=4" \
  -F "file=@/absolute/path/to/source-invoice.docx"
```

Example response:

```json
{
  "success": true,
  "data": {
    "doc_id": 7,
    "original_filename": "source-invoice.docx",
    "document_type": "invoice",
    "template_id": 4,
    "processing_status": "queued",
    "processing_error": "",
    "raw_text_preview": "",
    "extracted_data": {},
    "validation": {},
    "field_mapping": {},
    "workflow": {
      "stage": "submitted",
      "status": "pending"
    }
  },
  "errors": [],
  "message": "Document uploaded successfully and queued for AI processing."
}
```

### Check workflow and processing output

```bash
curl http://127.0.0.1:8000/workflow/7 \
  -H "Authorization: Bearer <jwt>"
```

Example response after processing:

```json
{
  "success": true,
  "data": {
    "doc_id": 7,
    "document_type": "invoice",
    "template_id": 4,
    "insights": {
      "summary": "DocuMint reviewed the invoice for finance workflows and generated operational suggestions.",
      "cost_optimization": [],
      "missing_clauses": [],
      "improvement_tips": []
    },
    "stage": "submitted",
    "status": "pending",
    "processing_status": "completed",
    "processing_error": "",
    "version": 1,
    "extracted_data": {
      "company_name": "Northwind Labs",
      "amount": "$4500.00",
      "service": "Managed cloud support",
      "date": "2026-04-08",
      "payment_terms": "Net 30"
    },
    "validation": {
      "is_valid": true,
      "errors": [],
      "warnings": [],
      "suggestions": [],
      "missing_fields": [],
      "mapped_fields": {},
      "ai_review": {
        "errors": [],
        "warnings": [],
        "suggestions": []
      }
    },
    "field_mapping": {
      "mapped_fields": {
        "company_name": {
          "placeholder": "company_name",
          "normalized_placeholder": "company_name",
          "source_field": "company_name",
          "value": "Northwind Labs",
          "confidence": 1.0,
          "matched": true
        }
      },
      "resolved_values": {
        "company_name": "Northwind Labs"
      },
      "missing_placeholders": []
    },
    "workflow_history": [],
    "version_history": []
  },
  "errors": [],
  "message": "Workflow details retrieved successfully."
}
```

### Generate a final DOCX

```bash
curl -X POST http://127.0.0.1:8000/generate \
  -H "Authorization: Bearer <jwt>" \
  -H "Content-Type: application/json" \
  -d '{
    "doc_id": 7,
    "document_type": "invoice",
    "template_id": 4,
    "field_overrides": {
      "payment_terms": "Net 15"
    },
    "force_generate": false
  }'
```

Example response:

```json
{
  "success": true,
  "data": {
    "doc_id": 7,
    "document_type": "invoice",
    "template_id": 4,
    "generated_filename": "invoice_doc_7_v2.docx",
    "generated_path": "/absolute/path/to/generated/invoice_doc_7_v2.docx",
    "download_url": "/download/7",
    "version": 2,
    "validation": {
      "is_valid": true,
      "errors": [],
      "warnings": [],
      "suggestions": [],
      "missing_fields": [],
      "mapped_fields": {},
      "ai_review": {
        "errors": [],
        "warnings": [],
        "suggestions": []
      }
    },
    "field_mapping": {
      "mapped_fields": {},
      "resolved_values": {},
      "missing_placeholders": []
    },
    "workflow": {
      "stage": "administrative",
      "status": "pending"
    }
  },
  "errors": [],
  "message": "Document generated successfully."
}
```

### Approve or reject as admin

Approve:

```bash
curl -X POST http://127.0.0.1:8000/workflow/approve \
  -H "Authorization: Bearer <admin-jwt>" \
  -H "Content-Type: application/json" \
  -d '{
    "doc_id": 7,
    "notes": "Approved by finance."
  }'
```

Reject:

```bash
curl -X POST http://127.0.0.1:8000/workflow/reject \
  -H "Authorization: Bearer <admin-jwt>" \
  -H "Content-Type: application/json" \
  -d '{
    "doc_id": 7,
    "notes": "Missing payment authorization."
  }'
```

### Roll back to an earlier version

```bash
curl -X POST http://127.0.0.1:8000/workflow/rollback \
  -H "Authorization: Bearer <admin-jwt>" \
  -H "Content-Type: application/json" \
  -d '{
    "doc_id": 7,
    "version_number": 1,
    "notes": "Restore the extracted baseline."
  }'
```

### Download the generated DOCX

```bash
curl http://127.0.0.1:8000/download/7 \
  -H "Authorization: Bearer <jwt>" \
  --output invoice_doc_7_v2.docx
```

## Notes

- If `OPENAI_API_KEY` is not set, DocuMint automatically uses a deterministic mock extraction and validation fallback.
- The first user created in a fresh database becomes the admin.
- FAISS retrieval is chunk-based and stores metadata such as `document_type`, `template_id`, and `chunk_index`.
- `GET /workflow/{doc_id}` is the main status endpoint for background upload processing, workflow history, and version history.
