from typing import Any, Literal

from pydantic import BaseModel, Field


DocumentType = Literal["invoice", "mou", "work_order", "purchase_order", "agreement", "compliance_document"]
WorkflowStage = Literal["draft", "mentor_review", "admin_review", "approved"]
WorkflowStatus = Literal["pending", "approved", "rejected"]
ProcessingStatus = Literal["queued", "processing", "completed", "failed"]
UserRole = Literal["user", "mentor", "admin"]


class ExtractedData(BaseModel):
    company_name: str | None = ""
    amount: str | None = ""
    service: str | None = ""
    date: str | None = ""
    payment_terms: str | None = ""


class ValidationPayload(BaseModel):
    is_valid: bool
    errors: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    suggestions: list[str] = Field(default_factory=list)
    missing_fields: list[str] = Field(default_factory=list)
    mapped_fields: dict[str, Any] = Field(default_factory=dict)
    ai_review: dict[str, Any] = Field(default_factory=dict)


class GenerateDocumentRequest(BaseModel):
    doc_id: int
    document_type: DocumentType
    template_id: int | None = None
    sector_key: str | None = None
    field_overrides: dict[str, Any] = Field(default_factory=dict)
    force_generate: bool = False


class WorkflowUpdateRequest(BaseModel):
    doc_id: int
    stage: WorkflowStage
    status: WorkflowStatus
    notes: str | None = None


class WorkflowDecisionRequest(BaseModel):
    doc_id: int
    notes: str | None = None


class WorkflowMentorReviewRequest(BaseModel):
    doc_id: int
    notes: str = Field(..., min_length=3, max_length=1500)


class WorkflowCommentRequest(BaseModel):
    doc_id: int
    notes: str = Field(..., min_length=3, max_length=1500)


class WorkflowRollbackRequest(BaseModel):
    doc_id: int
    version_number: int = Field(..., ge=1)
    notes: str | None = None


class MentorAssignmentRequest(BaseModel):
    founder_id: int
    mentor_id: int


class AiChatRequest(BaseModel):
    doc_id: int | None = None
    extracted_data: dict[str, Any]
    validation_errors: list[str] = Field(default_factory=list)
    document_type: str | None = None
    sector_key: str | None = None
    user_query: str | None = None


class AiChatResponse(BaseModel):
    messages: list[str]


class AiAutoFixRequest(BaseModel):
    doc_id: int | None = None
    extracted_data: dict[str, Any]
    errors: list[str] = Field(default_factory=list)
    document_type: str | None = None
    sector_key: str | None = None


class AiAutoFixResponse(BaseModel):
    fixed_data: dict[str, Any]
    changes: list[str]
    applied_fields: list[str] = Field(default_factory=list)
    validation: dict[str, Any] = Field(default_factory=dict)
    insights: dict[str, Any] = Field(default_factory=dict)
    field_mapping: dict[str, Any] = Field(default_factory=dict)
