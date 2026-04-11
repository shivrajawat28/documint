import { SECTORS, getSectorByKey } from "../data/sectors";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";
const SESSION_STORAGE_KEY = "documint.session.v3";

class ApiError extends Error {
  constructor(message, { status = 500, errors = [], data = {} } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
    this.data = data;
  }
}

export const ROLE_OPTIONS = [
  { value: "user", label: "Startup Founder" },
  { value: "mentor", label: "Mentor" },
  { value: "administrative", label: "Administrative" },
  { value: "administrator", label: "Admin" },
];

export const ROLE_LABELS = ROLE_OPTIONS.reduce((labels, role) => {
  labels[role.value] = role.label;
  return labels;
}, {});

export const DOCUMENT_STATUSES = {
  pending: "Pending Review",
  approved: "Approved",
  rejected: "Needs Changes",
};

export const DEMO_ACCOUNTS = [];

const DOCUMENT_TYPE_LABELS = {
  invoice: "Invoice",
  work_order: "Work Order",
  mou: "MoU",
  purchase_order: "Purchase Order",
  agreement: "Agreement",
  compliance_document: "Compliance Document",
};

function canUseStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function readSession() {
  if (!canUseStorage()) {
    return { token: null };
  }
  try {
    const rawValue = window.localStorage.getItem(SESSION_STORAGE_KEY);
    return rawValue ? JSON.parse(rawValue) : { token: null };
  } catch (error) {
    return { token: null };
  }
}

function writeSession(session) {
  if (canUseStorage()) {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  }
}

function clearSession() {
  if (canUseStorage()) {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  }
}

export function isAdminLikeRole(role) {
  return ["administrator", "administrative"].includes(role);
}

function toFrontendRole(role) {
  if (role === "admin") {
    return "administrator";
  }
  return role || "user";
}

function toBackendRole(role) {
  if (role === "administrator") {
    return "admin";
  }
  return role || "user";
}

function sortDocuments(documents) {
  return [...documents].sort((leftDocument, rightDocument) =>
    (rightDocument.updatedAt || rightDocument.createdAt).localeCompare(leftDocument.updatedAt || leftDocument.createdAt),
  );
}

function sortTemplates(templates) {
  return [...templates].sort((leftTemplate, rightTemplate) => {
    const sectorCompare = (leftTemplate.sectorLabel || "").localeCompare(rightTemplate.sectorLabel || "");
    if (sectorCompare !== 0) {
      return sectorCompare;
    }
    return (leftTemplate.name || "").localeCompare(rightTemplate.name || "");
  });
}

function humanizeFieldKey(fieldKey) {
  return String(fieldKey || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function normalizeFieldsForApi(fields = {}) {
  return Object.entries(fields).reduce((accumulator, [key, value]) => {
    const normalizedKey = String(key).trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    if (normalizedKey) {
      accumulator[normalizedKey] = value;
    }
    return accumulator;
  }, {});
}

function denormalizeFields(extractedData = {}) {
  return Object.entries(extractedData).reduce((accumulator, [key, value]) => {
    accumulator[humanizeFieldKey(key)] = value;
    return accumulator;
  }, {});
}

function deriveApprovalNote(document) {
  const latestFeedbackNote = String(document.latest_feedback_note || "").trim();
  if (document.processing_status === "failed") {
    return document.processing_error || "Processing failed. Manual review required.";
  }
  if (document.status === "approved") {
    return latestFeedbackNote || "Approved by administration with e-signature and ready for download.";
  }
  if (document.status === "rejected") {
    return latestFeedbackNote || "Returned to the founder for corrections and another generation pass.";
  }
  if (latestFeedbackNote && document.stage === "draft" && document.generated_filename) {
    return latestFeedbackNote;
  }
  if (document.stage === "mentor_review") {
    return `Waiting for ${document.current_holder?.label || document.assigned_mentor_name || "the assigned mentor"} to review the unsigned draft.`;
  }
  if (document.stage === "admin_review") {
    return latestFeedbackNote || "Waiting for administration review and e-signature.";
  }
  if (document.stage === "draft" && document.generated_filename) {
    return `Draft is back with ${document.current_holder?.label || "the founder"} for edits.`;
  }
  if (document.processing_status === "completed") {
    return "Extraction complete. Review fields and generate a tracked output.";
  }
  return "Document uploaded and queued for AI processing.";
}

function mapUser(user) {
  if (!user) {
    return null;
  }
  return {
    id: user.id,
    name: user.full_name,
    email: user.email,
    role: toFrontendRole(user.role),
    department: user.department || null,
    assignedMentorId: user.assigned_mentor_id ?? null,
    assignedMentorName: user.assigned_mentor_name ?? "",
    hasSignature: Boolean(user.has_signature),
    createdAt: user.created_at,
  };
}

function mapTemplate(template) {
  const sector = getSectorByKey(template.sector_key);
  return {
    id: template.id,
    name: template.name,
    sectorKey: template.sector_key,
    sectorLabel: sector.label,
    sectorCode: sector.code,
    documentType: template.document_type,
    documentTypeLabel: DOCUMENT_TYPE_LABELS[template.document_type] || humanizeFieldKey(template.document_type),
    placeholders: template.placeholders || [],
    createdByName: template.created_by_name || "System",
    createdAt: template.created_at,
    updatedAt: template.updated_at,
    isActive: Boolean(template.is_active),
    version: template.version,
    deletedAt: template.deleted_at,
    metadata: template.metadata || {},
    thumbnailUrl: template.id ? `${API_BASE_URL}/templates/${template.id}/thumbnail` : null,
  };
}

function mapWorkflowHistoryEntry(entry = {}) {
  return {
    id: entry.id,
    action: entry.action,
    stage: entry.stage,
    status: entry.status,
    notes: entry.notes || "",
    metadata: entry.metadata || {},
    actorRole: entry.actor_role,
    changedAt: entry.changed_at,
    changedByName: entry.changed_by_name || "System",
  };
}

function mapVersion(version = {}) {
  return {
    id: version.id,
    versionNumber: version.version_number,
    action: version.action,
    templateId: version.template_id,
    generatedPath: version.generated_path,
    generatedFilename: version.generated_filename,
    createdAt: version.created_at,
    editedBy: version.edited_by,
    editedByName: version.edited_by_name || "System",
    extractedData: version.extracted_data || {},
    validation: version.validation || {},
    insights: version.insights || {},
    fieldMapping: version.field_mapping || {},
    changesSummary: version.changes_summary || [],
  };
}

function mapDocument(document) {
  const sector = getSectorByKey(document.sector_key || "technology");
  const displayId = document.tracking_id || `REQ-${String(document.id).padStart(4, "0")}`;

  return {
    backendId: document.id,
    id: displayId,
    trackingId: document.tracking_id,
    ownerId: document.user_id,
    ownerName: document.owner_name || "Unknown Owner",
    ownerEmail: document.owner_email || "",
    ownerRole: document.owner_role || "user",
    sectorKey: document.sector_key || sector.key,
    sectorLabel: document.sector_label || sector.label,
    sectorCode: sector.code,
    docTypeKey: document.document_type,
    docType: DOCUMENT_TYPE_LABELS[document.document_type] || humanizeFieldKey(document.document_type || "document"),
    template: document.template_name || DOCUMENT_TYPE_LABELS[document.document_type] || "Template Pending",
    templateId: document.template_id,
    templateSourceFilename: document.template_source_filename || "",
    fileName: document.original_filename,
    fields: denormalizeFields(document.extracted_data || {}),
    extractedData: document.extracted_data || {},
    insights: document.insights || {},
    validation: document.validation || {},
    fieldMapping: document.field_mapping || {},
    assignedMentorId: document.assigned_mentor_id ?? null,
    assignedMentorName: document.assigned_mentor_name || "",
    currentHolder: document.current_holder || null,
    stage: document.stage,
    status: document.status || "pending",
    statusLabel: DOCUMENT_STATUSES[document.status] || DOCUMENT_STATUSES.pending,
    approvalNote: deriveApprovalNote(document),
    processingStatus: document.processing_status,
    processingError: document.processing_error,
    latestFeedbackNote: document.latest_feedback_note || "",
    latestFeedbackRole: document.latest_feedback_role || "",
    latestFeedbackAt: document.latest_feedback_at || "",
    generatedFilename: document.generated_filename,
    generatedPath: document.generated_path,
    createdAt: document.created_at,
    updatedAt: document.updated_at,
    version: document.version,
    workflowHistory: (document.workflow_history || []).map(mapWorkflowHistoryEntry),
    versionHistory: (document.version_history || []).map(mapVersion),
    downloadUrl: document.generated_path ? `${API_BASE_URL}/download/${document.id}` : null,
  };
}

async function request(path, { method = "GET", body, token, headers = {}, parseJson = true } = {}) {
  const requestHeaders = { ...headers };
  let payload = body;

  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  if (body && !(body instanceof FormData)) {
    requestHeaders["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: requestHeaders,
    body: payload,
  });

  if (!parseJson) {
    return response;
  }

  let parsed = null;
  try {
    parsed = await response.json();
  } catch (error) {
    parsed = null;
  }

  if (!response.ok || !parsed?.success) {
    const errorMessage = parsed?.message || parsed?.errors?.[0] || "Request failed.";
    throw new ApiError(errorMessage, {
      status: response.status,
      errors: parsed?.errors || [],
      data: parsed?.data || {},
    });
  }

  return parsed.data;
}

async function buildSnapshot(token = null) {
  const templatesPayload = await request("/templates");
  const publicTemplates = sortTemplates((templatesPayload.templates || []).map(mapTemplate));

  if (!token) {
    return {
      currentUser: null,
      documents: [],
      templates: publicTemplates,
      dashboard: null,
      adminTemplates: [],
      adminUsers: { founders: [], mentors: [], admins: [], administratives: [] },
    };
  }

  try {
    const [mePayload, documentsPayload, dashboardPayload] = await Promise.all([
      request("/me", { token }),
      request("/documents", { token }),
      request("/dashboard/summary", { token }),
    ]);

    const currentUser = mapUser(mePayload.user);
    let adminTemplates = [];
    let adminUsers = { founders: [], mentors: [], admins: [], administratives: [] };

    if (isAdminLikeRole(currentUser?.role)) {
      const [adminTemplatesPayload, adminUsersPayload] = await Promise.all([
        request("/admin/templates", { token }),
        request("/admin/users", { token }),
      ]);
      adminTemplates = sortTemplates((adminTemplatesPayload.templates || []).map(mapTemplate));
      adminUsers = {
        founders: (adminUsersPayload.founders || []).map(mapUser),
        mentors: (adminUsersPayload.mentors || []).map(mapUser),
        admins: (adminUsersPayload.admins || []).map(mapUser),
        administratives: (adminUsersPayload.administratives || []).map(mapUser),
      };
    }

    return {
      currentUser,
      documents: sortDocuments((documentsPayload.documents || []).map(mapDocument)),
      templates: publicTemplates,
      dashboard: dashboardPayload,
      adminTemplates,
      adminUsers,
    };
  } catch (error) {
    clearSession();
    return {
      currentUser: null,
      documents: [],
      templates: publicTemplates,
      dashboard: null,
      adminTemplates: [],
      adminUsers: { founders: [], mentors: [], admins: [], administratives: [] },
    };
  }
}

export async function initializeLocalDb() {
  return buildSnapshot(readSession().token);
}

export async function getAppSnapshot() {
  return buildSnapshot(readSession().token);
}

export function getLandingPageForUser(user) {
  return isAdminLikeRole(user?.role) || user?.role === "mentor" ? "profile" : "home";
}

export async function signInUser({ email, password }) {
  try {
    const payload = await request("/login", {
      method: "POST",
      body: { email, password },
    });
    writeSession({ token: payload.access_token });
    return {
      ok: true,
      user: mapUser(payload.user),
      snapshot: await buildSnapshot(payload.access_token),
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message,
      validation: error.data?.validation || null,
      fieldMapping: error.data?.field_mapping || null,
    };
  }
}

export async function registerUser({ name, email, password, role }) {
  try {
    const payload = await request("/signup", {
      method: "POST",
      body: {
        full_name: name,
        email,
        password,
        role: toBackendRole(role),
      },
    });
    writeSession({ token: payload.access_token });
    return {
      ok: true,
      user: mapUser(payload.user),
      snapshot: await buildSnapshot(payload.access_token),
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message,
      validation: error.data?.validation || null,
      fieldMapping: error.data?.field_mapping || null,
    };
  }
}

export async function signOutUser() {
  clearSession();
  return buildSnapshot(null);
}

export async function uploadSourceDocument({ file, documentType = null, sectorKey = null, templateId = null }) {
  const session = readSession();
  if (!session.token) {
    return {
      ok: false,
      error: "Please sign in before uploading a document.",
    };
  }

  try {
    const formData = new FormData();
    formData.append("file", file);
    if (documentType) {
      formData.append("document_type", documentType);
    }
    if (sectorKey) {
      formData.append("sector_key", sectorKey);
    }
    if (templateId) {
      formData.append("template_id", String(templateId));
    }

    const payload = await request("/upload", {
      method: "POST",
      body: formData,
      token: session.token,
    });

    return {
      ok: true,
      document: payload,
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message,
    };
  }
}

export async function getWorkflowDetails(docId) {
  const session = readSession();
  return request(`/workflow/${docId}`, { token: session.token });
}

export async function getDocumentDetail(docId) {
  const session = readSession();
  const payload = await request(`/documents/${docId}`, { token: session.token });
  return mapDocument(payload);
}

export async function getDocumentVersions(docId) {
  const session = readSession();
  const payload = await request(`/documents/${docId}/versions`, { token: session.token });
  return (payload.versions || []).map(mapVersion);
}

export async function waitForDocumentProcessing(docId, { attempts = 30, intervalMs = 1200 } = {}) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const payload = await getWorkflowDetails(docId);
    if (payload.processing_status === "completed" || payload.processing_status === "failed") {
      return payload;
    }
    await new Promise((resolve) => window.setTimeout(resolve, intervalMs));
  }
  throw new Error("Document processing timed out. Please try again.");
}

export async function generateTrackedDocument({
  docId,
  documentType,
  templateId,
  sectorKey,
  fields,
  forceGenerate = false,
}) {
  const session = readSession();
  try {
    const payload = await request("/generate", {
      method: "POST",
      token: session.token,
      body: {
        doc_id: docId,
        document_type: documentType,
        template_id: templateId,
        sector_key: sectorKey,
        field_overrides: normalizeFieldsForApi(fields),
        force_generate: forceGenerate,
      },
    });

    return {
      ok: true,
      document: payload,
      snapshot: await buildSnapshot(session.token),
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message,
    };
  }
}

export async function downloadGeneratedDocument(docId, fallbackName = "documint-output.docx") {
  const session = readSession();
  const response = await request(`/download/${docId}`, {
    token: session.token,
    parseJson: false,
  });

  if (!response.ok) {
    throw new Error("Unable to download the generated document.");
  }

  const blob = await response.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = fallbackName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(objectUrl);
}

export async function downloadDocumentVersion(docId, versionNumber, fallbackName = `documint-version-${versionNumber}.docx`) {
  const session = readSession();
  const response = await request(`/download/${docId}/versions/${versionNumber}`, {
    token: session.token,
    parseJson: false,
  });

  if (!response.ok) {
    throw new Error("Unable to download the requested version.");
  }

  const blob = await response.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = fallbackName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(objectUrl);
}

export async function updateDocumentStatus({ documentId, status, reviewer, notes }) {
  const session = readSession();
  if (!(isAdminLikeRole(reviewer?.role) || reviewer?.role === "mentor")) {
    return {
      ok: false,
      error: "Only mentors or administrators can update request statuses.",
    };
  }

  const endpoint = status === "approved" ? "/workflow/approve" : "/workflow/reject";
  const fallbackNote =
    reviewer.role === "mentor"
      ? status === "approved"
        ? "Mentor approved the draft and forwarded it to administration."
        : "Mentor requested changes and returned the draft to the founder."
      : status === "approved"
        ? "Approved by the administrator with e-signature."
        : "Administration requested changes before final approval.";

  try {
    await request(endpoint, {
      method: "POST",
      token: session.token,
      body: {
        doc_id: documentId,
        notes: notes || fallbackNote,
      },
    });

    return {
      ok: true,
      snapshot: await buildSnapshot(session.token),
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message,
    };
  }
}

export async function addMentorReview({ documentId, notes }) {
  const session = readSession();
  try {
    await request("/workflow/mentor-review", {
      method: "POST",
      token: session.token,
      body: {
        doc_id: documentId,
        notes,
      },
    });

    return {
      ok: true,
      snapshot: await buildSnapshot(session.token),
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message,
    };
  }
}

export async function addWorkflowComment({ documentId, notes }) {
  const session = readSession();
  try {
    await request("/workflow/comment", {
      method: "POST",
      token: session.token,
      body: {
        doc_id: documentId,
        notes,
      },
    });

    return {
      ok: true,
      snapshot: await buildSnapshot(session.token),
      detail: await getDocumentDetail(documentId),
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message,
    };
  }
}

export async function rollbackDocumentVersion({ documentId, versionNumber, notes }) {
  const session = readSession();
  try {
    await request(`/documents/${documentId}/rollback`, {
      method: "POST",
      token: session.token,
      body: {
        doc_id: documentId,
        version_number: versionNumber,
        notes: notes || `Rollback to version ${versionNumber}.`,
      },
    });

    return {
      ok: true,
      snapshot: await buildSnapshot(session.token),
      detail: await getDocumentDetail(documentId),
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message,
    };
  }
}

export async function addSectorTemplate({ user, sectorKey, documentType, name, file, thumbnail = null, activate = true }) {
  const session = readSession();
  if (!isAdminLikeRole(user?.role)) {
    return {
      ok: false,
      error: "Only administrators can upload templates.",
    };
  }

  if (!file) {
    return {
      ok: false,
      error: "Please choose a supported template file.",
    };
  }

  try {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("document_type", documentType);
    formData.append("sector_key", sectorKey);
    formData.append("name", name);
    formData.append("activate", String(activate));
    if (thumbnail) {
      formData.append("thumbnail", thumbnail);
    }

    await request("/admin/templates/upload", {
      method: "POST",
      token: session.token,
      body: formData,
    });

    const snapshot = await buildSnapshot(session.token);
    const template =
      snapshot.adminTemplates.find(
        (entry) => entry.name === name && entry.sectorKey === sectorKey && entry.documentType === documentType,
      ) || null;

    return {
      ok: true,
      snapshot,
      template,
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message,
    };
  }
}

export async function deleteSectorTemplate({ user, templateId }) {
  const session = readSession();
  if (!isAdminLikeRole(user?.role)) {
    return {
      ok: false,
      error: "Only administrators can delete templates.",
    };
  }

  try {
    await request(`/admin/templates/${templateId}`, {
      method: "DELETE",
      token: session.token,
    });

    return {
      ok: true,
      snapshot: await buildSnapshot(session.token),
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message,
    };
  }
}

export async function assignFounderMentor({ founderId, mentorId }) {
  const session = readSession();
  try {
    await request("/admin/assign-mentor", {
      method: "POST",
      token: session.token,
      body: {
        founder_id: founderId,
        mentor_id: mentorId,
      },
    });

    return {
      ok: true,
      snapshot: await buildSnapshot(session.token),
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message,
    };
  }
}

export async function uploadAdminSignature(file) {
  const session = readSession();
  if (!file) {
    return {
      ok: false,
      error: "Please choose a PNG or JPG signature image.",
    };
  }

  try {
    const formData = new FormData();
    formData.append("file", file);
    await request("/admin/signature", {
      method: "POST",
      token: session.token,
      body: formData,
    });

    return {
      ok: true,
      snapshot: await buildSnapshot(session.token),
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message,
    };
  }
}

export async function listAvailableTemplates({ documentType, sectorKey }) {
  const search = new URLSearchParams();
  if (documentType) {
    search.set("document_type", documentType);
  }
  if (sectorKey) {
    search.set("sector_key", sectorKey);
  }
  const queryString = search.toString();
  const payload = await request(`/templates${queryString ? `?${queryString}` : ""}`);
  return sortTemplates((payload.templates || []).map(mapTemplate));
}

export function getTemplatesForSector(templates, sectorKey) {
  return sortTemplates(templates.filter((template) => template.sectorKey === sectorKey));
}

export function getVisibleDocumentsForUser(user, documents) {
  if (!user) {
    return [];
  }
  if (isAdminLikeRole(user.role) || user.role === "mentor") {
    return sortDocuments(documents);
  }
  return sortDocuments(documents.filter((document) => document.ownerId === user.id));
}

export function getStatusMeta(status) {
  if (status === "approved") {
    return {
      label: DOCUMENT_STATUSES.approved,
      tone: "success",
    };
  }

  if (status === "rejected") {
    return {
      label: DOCUMENT_STATUSES.rejected,
      tone: "warning",
    };
  }

  return {
    label: DOCUMENT_STATUSES.pending,
    tone: "accent",
  };
}

export function getDocumentTypeKeyFromLabel(label) {
  return Object.entries(DOCUMENT_TYPE_LABELS).find(([, currentLabel]) => currentLabel === label)?.[0] || "invoice";
}

export function getDocumentTypeLabel(typeKey) {
  return DOCUMENT_TYPE_LABELS[typeKey] || humanizeFieldKey(typeKey);
}

export async function updateUserDetails({ userId, role, department }) {
  const session = readSession();
  try {
    await request(`/admin/users/${userId}`, {
      method: "PATCH",
      token: session.token,
      body: { role: role ? toBackendRole(role) : role, department },
    });
    return {
      ok: true,
      snapshot: await buildSnapshot(session.token),
    };
  } catch (error) {
    return {
      ok: false,
      error: error.message,
    };
  }
}

export async function requestAiChat(payload) {
  const session = readSession();
  try {
    const data = await request("/ai/chat", {
      method: "POST",
      body: payload,
      token: session.token,
    });
    return { ok: true, messages: data.messages || [] };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

export async function requestAiAutoFix(payload) {
  const session = readSession();
  try {
    const data = await request("/ai/auto-fix", {
      method: "POST",
      body: payload,
      token: session.token,
    });
    return { ok: true, result: data };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

export { API_BASE_URL, humanizeFieldKey };
