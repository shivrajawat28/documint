import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Clock3,
  FileCheck,
  FileText,
  LayoutDashboard,
  Layers,
  LogOut,
  Search,
  ShieldCheck,
  UserCircle2,
  Users,
} from "lucide-react";
import { SECTORS } from "../data/sectors";
import DocumentDetailPanel from "../components/DocumentDetailPanel";
import ParallaxBlob from "../components/ParallaxBlob";
import Sidebar from "../components/Sidebar";
import AdministrativesPanel from "../components/AdministrativesPanel";
import {
  DOCUMENT_STATUSES,
  ROLE_LABELS,
  getStatusMeta,
  getVisibleDocumentsForUser,
  isAdminLikeRole,
} from "../lib/localDb";
import { getTheme } from "../theme";

function formatDate(dateValue) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(dateValue));
}

function getToneColors(theme, tone) {
  if (tone === "success") {
    return {
      background: theme.successLo,
      border: `${theme.success}55`,
      text: theme.success,
    };
  }

  if (tone === "warning") {
    return {
      background: `${theme.warning}18`,
      border: `${theme.warning}55`,
      text: theme.warning,
    };
  }

  return {
    background: theme.accentLo,
    border: `${theme.accent}55`,
    text: theme.accent,
  };
}

function MetricCard({ theme, label, value, helper, color }) {
  return (
    <div
      style={{
        borderRadius: 18,
        padding: "22px 20px",
        background: theme.card,
        border: `1px solid ${theme.border}`,
      }}
    >
      <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>{label}</div>
      <div style={{ fontSize: 30, fontWeight: 800, color, marginTop: 10, letterSpacing: "-1px" }}>{value}</div>
      <div style={{ fontSize: 12, color: theme.textSec, marginTop: 8 }}>{helper}</div>
    </div>
  );
}

function SearchInput({ theme, value, onChange, placeholder }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "12px 14px",
        borderRadius: 12,
        border: `1px solid ${theme.border}`,
        background: theme.card,
        minWidth: 260,
      }}
    >
      <Search size={16} color={theme.textMut} />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        style={{
          flex: 1,
          background: "none",
          border: "none",
          color: theme.text,
          fontSize: 14,
          outline: "none",
        }}
      />
    </div>
  );
}

function DocumentList({
  documents,
  theme,
  emptyText,
  canReview,
  userRole,
  onStatusChange,
  onMentorReview,
  onInspectDocument,
  onDownloadCurrent,
  onResubmitDocument,
}) {
  if (!documents.length) {
    return (
      <div
        style={{
          borderRadius: 18,
          padding: "28px 24px",
          border: `1px dashed ${theme.border}`,
          color: theme.textSec,
          textAlign: "center",
          background: theme.card,
        }}
      >
        {emptyText}
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {documents.map((document) => {
        const statusMeta = getStatusMeta(document.status);
        const toneColors = getToneColors(theme, statusMeta.tone);

        return (
          <div
            key={document.id}
            style={{
              borderRadius: 18,
              padding: "20px 22px",
              background: theme.card,
              border: `1px solid ${theme.border}`,
              display: "grid",
              gap: 14,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: theme.textMut, letterSpacing: "0.08em" }}>
                  TRACKING ID
                </div>
                <div style={{ fontSize: 24, fontWeight: 800, color: theme.text, marginTop: 6 }}>{document.id}</div>
                <div style={{ color: theme.textSec, fontSize: 13, marginTop: 6 }}>
                  {document.sectorLabel} · {document.docType} · {document.template}
                </div>
              </div>

              <div
                style={{
                  alignSelf: "flex-start",
                  padding: "7px 12px",
                  borderRadius: 999,
                  background: toneColors.background,
                  border: `1px solid ${toneColors.border}`,
                  color: toneColors.text,
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {DOCUMENT_STATUSES[document.status]}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
              <div>
                <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>FILE</div>
                <div style={{ fontSize: 13, color: theme.text, marginTop: 5 }}>{document.fileName}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>REQUESTED BY</div>
                <div style={{ fontSize: 13, color: theme.text, marginTop: 5 }}>{document.ownerName}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>CREATED</div>
                <div style={{ fontSize: 13, color: theme.text, marginTop: 5 }}>{formatDate(document.createdAt)}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>WORKFLOW</div>
                <div style={{ fontSize: 13, color: theme.text, marginTop: 5 }}>
                  {document.stage} · {document.processingStatus}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>CURRENT HOLDER</div>
                <div style={{ fontSize: 13, color: theme.text, marginTop: 5 }}>
                  {document.currentHolder?.label || "Founder"}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>ASSIGNED MENTOR</div>
                <div style={{ fontSize: 13, color: theme.text, marginTop: 5 }}>
                  {document.assignedMentorName || "Not assigned"}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>STATUS NOTE</div>
                <div style={{ fontSize: 13, color: theme.text, marginTop: 5 }}>{document.approvalNote}</div>
              </div>
            </div>

            {canReview && (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  onClick={() => onInspectDocument?.(document.backendId)}
                  style={{
                    padding: "10px 16px",
                    borderRadius: 10,
                    border: `1px solid ${theme.border}`,
                    background: "transparent",
                    color: theme.text,
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  View Timeline
                </button>
                {document.generatedFilename && (
                  <button
                    onClick={() =>
                      onDownloadCurrent?.(
                        document.backendId,
                        document.generatedFilename || `${document.id.toLowerCase()}-draft.docx`,
                      )
                    }
                    style={{
                      padding: "10px 16px",
                      borderRadius: 10,
                      border: `1px solid ${theme.border}`,
                      background: "transparent",
                      color: theme.text,
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    {document.status === "approved" ? "Download Approved" : "Download Unsigned Draft"}
                  </button>
                )}
                {isAdminLikeRole(userRole) && (
                  <>
                    <button
                      onClick={() => {
                        const note = window.prompt("Add an approval note before applying the e-signature:");
                        if (note !== null) {
                          onStatusChange(document.backendId, "approved", note.trim());
                        }
                      }}
                      style={{
                        padding: "10px 16px",
                        borderRadius: 10,
                        border: "none",
                        background: theme.grad,
                        color: "#fff",
                        fontSize: 13,
                        fontWeight: 700,
                      }}
                    >
                      Approve + E-sign
                    </button>
                    <button
                      onClick={() => {
                        const note = window.prompt("Tell the founder what should be fixed:");
                        if (note !== null) {
                          onStatusChange(document.backendId, "rejected", note.trim());
                        }
                      }}
                      style={{
                        padding: "10px 16px",
                        borderRadius: 10,
                        border: `1px solid ${theme.border}`,
                        background: "transparent",
                        color: theme.text,
                        fontSize: 13,
                        fontWeight: 600,
                      }}
                    >
                      Return to Founder
                    </button>
                  </>
                )}
                {userRole === "mentor" && (
                  <>
                    <button
                      onClick={() => {
                        const note = window.prompt("Add a mentor approval note before sending this to administration:");
                        if (note !== null) {
                          onStatusChange?.(document.backendId, "approved", note.trim());
                        }
                      }}
                      style={{
                        padding: "10px 16px",
                        borderRadius: 10,
                        border: "none",
                        background: theme.grad,
                        color: "#fff",
                        fontSize: 13,
                        fontWeight: 700,
                      }}
                    >
                      Send to Admin
                    </button>
                    <button
                      onClick={() => {
                        const note = window.prompt("Explain the mistakes that the founder should correct:");
                        if (note !== null) {
                          onStatusChange?.(document.backendId, "rejected", note.trim());
                        }
                      }}
                      style={{
                        padding: "10px 16px",
                        borderRadius: 10,
                        border: `1px solid ${theme.border}`,
                        background: "transparent",
                        color: theme.text,
                        fontSize: 13,
                        fontWeight: 600,
                      }}
                    >
                      Send Back to Founder
                    </button>
                    <button
                      onClick={() => {
                        const note = window.prompt("Add a mentor review note for this request:");
                        if (note?.trim()) {
                          onMentorReview?.(document.backendId, note.trim());
                        }
                      }}
                      style={{
                        padding: "10px 16px",
                        borderRadius: 10,
                        border: `1px solid ${theme.border}`,
                        background: "transparent",
                        color: theme.text,
                        fontSize: 13,
                        fontWeight: 600,
                      }}
                    >
                      Add Mentor Note
                    </button>
                  </>
                )}
              </div>
            )}

            {!canReview && (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  onClick={() => onInspectDocument?.(document.backendId)}
                  style={{
                    padding: "10px 16px",
                    borderRadius: 10,
                    border: `1px solid ${theme.border}`,
                    background: "transparent",
                    color: theme.text,
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  View Details
                </button>
                {userRole === "user" && (document.status === "rejected" || (document.stage === "draft" && document.generatedFilename)) && (
                  <button
                    onClick={() => onResubmitDocument?.(document.backendId)}
                    style={{
                      padding: "10px 16px",
                      borderRadius: 10,
                      border: "none",
                      background: theme.grad,
                      color: "#fff",
                      fontSize: 13,
                      fontWeight: 700,
                    }}
                  >
                    Edit & Resubmit
                  </button>
                )}
                {document.generatedFilename && (
                  <button
                    onClick={() =>
                      onDownloadCurrent?.(
                        document.backendId,
                        document.generatedFilename || `${document.id.toLowerCase()}-draft.docx`,
                      )
                    }
                    style={{
                      padding: "10px 16px",
                      borderRadius: 10,
                      border: `1px solid ${theme.border}`,
                      background: "transparent",
                      color: theme.text,
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    {document.status === "approved" ? "Download Approved" : "Download Draft"}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function TemplateManager({ theme, templates, onTemplateCreate, onTemplateDelete }) {
  const [templateForm, setTemplateForm] = useState({
    sectorKey: SECTORS[0].key,
    documentType: "invoice",
    name: "",
    file: null,
    thumbnail: null,
  });
  const [templateMessage, setTemplateMessage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [failedThumbnailIds, setFailedThumbnailIds] = useState({});

  const groupedTemplates = useMemo(
    () =>
      SECTORS.map((sector) => ({
        sector,
        templates: templates.filter((template) => template.sectorKey === sector.key),
      })),
    [templates],
  );

  const handleSubmit = async () => {
    setSubmitting(true);
    const result = await onTemplateCreate(templateForm);
    setSubmitting(false);

    if (!result.ok) {
      setTemplateMessage({ type: "error", text: result.error });
      return;
    }

    setTemplateMessage({
      type: "success",
      text: `${result.template?.name || templateForm.name} has been added for the ${SECTORS.find((sector) => sector.key === templateForm.sectorKey)?.label || templateForm.sectorKey} sector.`,
    });
    setTemplateForm((currentForm) => ({ ...currentForm, name: "", file: null, thumbnail: null }));
  };

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div
        style={{
          borderRadius: 18,
          padding: "22px 22px",
          background: theme.card,
          border: `1px solid ${theme.border}`,
          display: "grid",
          gap: 16,
        }}
      >
        <div>
          <div style={{ fontSize: 20, fontWeight: 800, color: theme.text }}>Sector Template Manager</div>
          <div style={{ color: theme.textSec, fontSize: 13, marginTop: 4 }}>
            Add sector-wise templates here. They will immediately appear in the upload flow whenever that sector is selected.
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "minmax(160px, 220px) minmax(160px, 220px) 1fr", gap: 12 }}>
          <select
            value={templateForm.sectorKey}
            onChange={(event) =>
              setTemplateForm((currentForm) => ({ ...currentForm, sectorKey: event.target.value }))
            }
            style={{
              padding: "12px 14px",
              borderRadius: 12,
              border: `1px solid ${theme.border}`,
              background: theme.card,
              color: theme.text,
              fontSize: 14,
              outline: "none",
            }}
          >
            {SECTORS.map((sector) => (
              <option key={sector.key} value={sector.key}>
                {sector.label}
              </option>
            ))}
          </select>

          <select
            value={templateForm.documentType}
            onChange={(event) =>
              setTemplateForm((currentForm) => ({ ...currentForm, documentType: event.target.value }))
            }
            style={{
              padding: "12px 14px",
              borderRadius: 12,
              border: `1px solid ${theme.border}`,
              background: theme.card,
              color: theme.text,
              fontSize: 14,
              outline: "none",
            }}
          >
            {[
              ["invoice", "Invoice"],
              ["work_order", "Work Order"],
              ["mou", "MoU"],
              ["purchase_order", "Purchase Order"],
              ["agreement", "Agreement"],
              ["compliance_document", "Compliance Document"],
            ].map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          <input
            value={templateForm.name}
            onChange={(event) =>
              setTemplateForm((currentForm) => ({ ...currentForm, name: event.target.value }))
            }
            placeholder="Enter a new sector template name"
            style={{
              padding: "12px 14px",
              borderRadius: 12,
              border: `1px solid ${theme.border}`,
              background: theme.card,
              color: theme.text,
              fontSize: 14,
              outline: "none",
            }}
          />

        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 12 }}>
          <input
            type="file"
            accept=".docx,.txt,.pdf,.ppt,.pptx,.jpg,.jpeg,.png"
            onChange={(event) =>
              setTemplateForm((currentForm) => ({ ...currentForm, file: event.target.files?.[0] || null }))
            }
            style={{
              padding: "12px 14px",
              borderRadius: 12,
              border: `1px solid ${theme.border}`,
              background: theme.card,
              color: theme.text,
              fontSize: 14,
              outline: "none",
            }}
          />
          <input
            type="file"
            accept=".png,.jpg,.jpeg"
            onChange={(event) =>
              setTemplateForm((currentForm) => ({ ...currentForm, thumbnail: event.target.files?.[0] || null }))
            }
            style={{
              padding: "12px 14px",
              borderRadius: 12,
              border: `1px solid ${theme.border}`,
              background: theme.card,
              color: theme.text,
              fontSize: 14,
              outline: "none",
            }}
          />
          <button
            onClick={handleSubmit}
            disabled={submitting}
            style={{
              padding: "12px 18px",
              borderRadius: 12,
              border: "none",
              background: submitting ? theme.border : theme.grad,
              color: submitting ? theme.textMut : "#fff",
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            {submitting ? "Uploading..." : "Upload Template"}
          </button>
        </div>

        {templateMessage && (
          <div
            style={{
              borderRadius: 12,
              padding: "12px 14px",
              background: templateMessage.type === "success" ? theme.successLo : theme.dangerLo,
              border: `1px solid ${templateMessage.type === "success" ? `${theme.success}44` : `${theme.danger}44`
                }`,
              color: templateMessage.type === "success" ? theme.success : theme.danger,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            {templateMessage.text}
          </div>
        )}
      </div>

      <div style={{ display: "grid", gap: 16 }}>
        {groupedTemplates.map(({ sector, templates: sectorTemplates }) => (
          <div
            key={sector.key}
            style={{
              borderRadius: 18,
              padding: "20px 22px",
              background: theme.card,
              border: `1px solid ${theme.border}`,
              display: "grid",
              gap: 14,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontSize: 18, fontWeight: 800, color: theme.text }}>{sector.label}</div>
                <div style={{ color: theme.textSec, fontSize: 13, marginTop: 4 }}>{sector.description}</div>
              </div>
              <div
                style={{
                  padding: "5px 10px",
                  borderRadius: 999,
                  background: theme.accentLo,
                  border: `1px solid ${theme.accent}33`,
                  color: theme.accent,
                  fontSize: 12,
                  fontWeight: 800,
                }}
              >
                {sectorTemplates.length} templates
              </div>
            </div>

            {sectorTemplates.length ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 12 }}>
                {sectorTemplates.map((template) => (
                  <div
                    key={template.id}
                    style={{
                      borderRadius: 14,
                      padding: "16px 16px",
                      border: `1px solid ${theme.border}`,
                      background: theme.bgAlt,
                      display: "grid",
                      gap: 12,
                    }}
                  >
                    <div
                      style={{
                        borderRadius: 12,
                        height: 140,
                        overflow: "hidden",
                        background: theme.card,
                        border: `1px solid ${theme.border}`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {template.thumbnailUrl && !failedThumbnailIds[template.id] ? (
                        <img
                          src={template.thumbnailUrl}
                          alt={template.name}
                          onError={() =>
                            setFailedThumbnailIds((current) => ({ ...current, [template.id]: true }))
                          }
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      ) : (
                        <div style={{ color: theme.textMut, fontSize: 12, fontWeight: 700 }}>
                          Thumbnail preview
                        </div>
                      )}
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: theme.text }}>{template.name}</div>
                    <div style={{ color: theme.textSec, fontSize: 12, marginTop: 8 }}>
                      Added by {template.createdByName} on {formatDate(template.createdAt)}
                    </div>
                    <div style={{ color: theme.textMut, fontSize: 12, marginTop: 6 }}>
                      {template.documentTypeLabel} · v{template.version}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12, gap: 10, flexWrap: "wrap" }}>
                      <div style={{ color: theme.textSec, fontSize: 12 }}>
                        {template.placeholders.length
                          ? `${template.placeholders.length} placeholders`
                          : "Reference asset template"}
                      </div>
                      {!template.metadata?.default && (
                        <button
                          onClick={async () => {
                            const confirmed = window.confirm(`Delete template "${template.name}"?`);
                            if (!confirmed) {
                              return;
                            }
                            const result = await onTemplateDelete?.(template.id);
                            if (!result?.ok) {
                              setTemplateMessage({ type: "error", text: result?.error || "Unable to delete template." });
                              return;
                            }
                            setTemplateMessage({ type: "success", text: `${template.name} has been removed.` });
                          }}
                          style={{
                            padding: "8px 12px",
                            borderRadius: 10,
                            border: `1px solid ${theme.border}`,
                            background: "transparent",
                            color: theme.text,
                            fontSize: 12,
                            fontWeight: 700,
                          }}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div
                style={{
                  borderRadius: 14,
                  padding: "16px 16px",
                  border: `1px dashed ${theme.border}`,
                  color: theme.textSec,
                  textAlign: "center",
                }}
              >
                No admin templates added for this sector yet.
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function SignatureManager({ theme, user, onUploadSignature }) {
  const [signatureFile, setSignatureFile] = useState(null);
  const [message, setMessage] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleUpload = async () => {
    setSubmitting(true);
    const result = await onUploadSignature?.(signatureFile);
    setSubmitting(false);
    if (!result?.ok) {
      setMessage({ type: "error", text: result?.error || "Unable to upload signature." });
      return;
    }
    setSignatureFile(null);
    setMessage({ type: "success", text: "Administrator e-signature uploaded successfully." });
  };

  return (
    <div
      style={{
        borderRadius: 18,
        padding: "22px 22px",
        background: theme.card,
        border: `1px solid ${theme.border}`,
        display: "grid",
        gap: 14,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 800, color: theme.text }}>Administrator E-signature</div>
          <div style={{ color: theme.textSec, fontSize: 13, marginTop: 4 }}>
            Once uploaded, this signature is automatically stamped on every document you approve.
          </div>
        </div>
        <div
          style={{
            padding: "6px 10px",
            borderRadius: 999,
            background: user.hasSignature ? theme.successLo : `${theme.warning}14`,
            border: `1px solid ${user.hasSignature ? `${theme.success}44` : `${theme.warning}44`}`,
            color: user.hasSignature ? theme.success : theme.warning,
            fontSize: 12,
            fontWeight: 800,
          }}
        >
          {user.hasSignature ? "Signature Ready" : "Signature Missing"}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 12 }}>
        <input
          type="file"
          accept=".png,.jpg,.jpeg"
          onChange={(event) => setSignatureFile(event.target.files?.[0] || null)}
          style={{
            padding: "12px 14px",
            borderRadius: 12,
            border: `1px solid ${theme.border}`,
            background: theme.card,
            color: theme.text,
            fontSize: 14,
            outline: "none",
          }}
        />
        <button
          onClick={handleUpload}
          disabled={submitting}
          style={{
            padding: "12px 18px",
            borderRadius: 12,
            border: "none",
            background: submitting ? theme.border : theme.grad,
            color: submitting ? theme.textMut : "#fff",
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          {submitting ? "Uploading..." : "Upload Signature"}
        </button>
      </div>

      {message && (
        <div
          style={{
            borderRadius: 12,
            padding: "12px 14px",
            background: message.type === "success" ? theme.successLo : theme.dangerLo,
            border: `1px solid ${message.type === "success" ? `${theme.success}44` : `${theme.danger}44`}`,
            color: message.type === "success" ? theme.success : theme.danger,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {message.text}
        </div>
      )}
    </div>
  );
}

function MentorAssignmentManager({ theme, founders = [], mentors = [], onAssignMentor }) {
  const [message, setMessage] = useState(null);
  const [selectedMentors, setSelectedMentors] = useState({});
  const [savingFounderId, setSavingFounderId] = useState(null);

  useEffect(() => {
    setSelectedMentors(
      founders.reduce((accumulator, founder) => {
        accumulator[founder.id] = founder.assignedMentorId || "";
        return accumulator;
      }, {}),
    );
  }, [founders]);

  if (!founders.length) {
    return (
      <div
        style={{
          borderRadius: 18,
          padding: "22px 22px",
          background: theme.card,
          border: `1px solid ${theme.border}`,
          color: theme.textSec,
        }}
      >
        No founders are available yet for mentor assignment.
      </div>
    );
  }

  return (
    <div
      style={{
        borderRadius: 18,
        padding: "22px 22px",
        background: theme.card,
        border: `1px solid ${theme.border}`,
        display: "grid",
        gap: 16,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, color: theme.text }}>
        <Users size={18} color={theme.accent} />
        <div>
          <div style={{ fontSize: 18, fontWeight: 800 }}>Founder to Mentor Assignment</div>
          <div style={{ color: theme.textSec, fontSize: 13, marginTop: 4 }}>
            Assign every founder to a mentor so newly generated drafts route into the correct mentor queue.
          </div>
        </div>
      </div>

      {message && (
        <div
          style={{
            borderRadius: 12,
            padding: "12px 14px",
            background: message.type === "success" ? theme.successLo : theme.dangerLo,
            border: `1px solid ${message.type === "success" ? `${theme.success}44` : `${theme.danger}44`}`,
            color: message.type === "success" ? theme.success : theme.danger,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {message.text}
        </div>
      )}

      <div style={{ display: "grid", gap: 12 }}>
        {founders.map((founder) => (
          <div
            key={founder.id}
            style={{
              borderRadius: 14,
              padding: "16px 16px",
              background: theme.bgAlt,
              border: `1px solid ${theme.border}`,
              display: "grid",
              gridTemplateColumns: "minmax(180px, 1.4fr) minmax(180px, 1fr) auto",
              gap: 12,
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ color: theme.text, fontSize: 14, fontWeight: 700 }}>{founder.name}</div>
              <div style={{ color: theme.textSec, fontSize: 12, marginTop: 4 }}>{founder.email}</div>
              <div style={{ color: theme.textMut, fontSize: 12, marginTop: 4 }}>
                Current mentor: {founder.assignedMentorName || "Not assigned"}
              </div>
            </div>

            <select
              value={selectedMentors[founder.id] || ""}
              onChange={(event) =>
                setSelectedMentors((current) => ({ ...current, [founder.id]: Number(event.target.value) || "" }))
              }
              style={{
                padding: "12px 14px",
                borderRadius: 12,
                border: `1px solid ${theme.border}`,
                background: theme.card,
                color: theme.text,
                fontSize: 14,
                outline: "none",
              }}
            >
              <option value="">Select mentor</option>
              {mentors.map((mentor) => (
                <option key={mentor.id} value={mentor.id}>
                  {mentor.name}
                </option>
              ))}
            </select>

            <button
              onClick={async () => {
                setSavingFounderId(founder.id);
                const result = await onAssignMentor?.({
                  founderId: founder.id,
                  mentorId: Number(selectedMentors[founder.id]),
                });
                setSavingFounderId(null);
                if (!result?.ok) {
                  setMessage({ type: "error", text: result?.error || "Unable to assign mentor." });
                  return;
                }
                const assignedMentor = mentors.find((mentor) => mentor.id === Number(selectedMentors[founder.id]));
                setMessage({
                  type: "success",
                  text: `${founder.name} is now assigned to ${assignedMentor?.name || "the selected mentor"}.`,
                });
              }}
              disabled={!selectedMentors[founder.id] || savingFounderId === founder.id}
              style={{
                padding: "12px 16px",
                borderRadius: 12,
                border: "none",
                background: !selectedMentors[founder.id] || savingFounderId === founder.id ? theme.border : theme.grad,
                color: !selectedMentors[founder.id] || savingFounderId === founder.id ? theme.textMut : "#fff",
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              {savingFounderId === founder.id ? "Saving..." : "Assign Mentor"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ProfilePage({
  mode,
  user,
  documents,
  templates,
  adminTemplates = [],
  adminUsers = { founders: [], mentors: [], admins: [], administratives: [] },
  dashboard,
  setPage,
  onLogout,
  onStatusChange,
  onMentorReview,
  onTemplateCreate,
  onTemplateDelete,
  onDocumentInspect,
  onWorkflowComment,
  onRollbackVersion,
  onDownloadCurrent,
  onAssignMentor,
  onUploadSignature,
  onResubmitDocument,
  onAdminUsersUpdated,
}) {
  const theme = getTheme(mode);
  const isAdmin = user.role === "administrator";
  const isAdminLike = isAdminLikeRole(user.role);
  const isAdministrative = user.role === "administrative";
  const isMentor = user.role === "mentor";
  const [activeTab, setActiveTab] = useState(isAdminLike ? "overview" : "dashboard");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDocumentId, setSelectedDocumentId] = useState(null);
  const [selectedDocumentDetail, setSelectedDocumentDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    setActiveTab(isAdminLike ? "overview" : "dashboard");
    setSearchQuery("");
    setSelectedDocumentId(null);
    setSelectedDocumentDetail(null);
  }, [isAdminLike, isAdministrative, user.id]);

  const loadDocumentDetail = async (documentId) => {
    setSelectedDocumentId(documentId);
    setDetailLoading(true);
    try {
      const detail = await onDocumentInspect?.(documentId);
      setSelectedDocumentDetail(detail || null);
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshSelectedDocument = async () => {
    if (!selectedDocumentId) {
      return;
    }
    await loadDocumentDetail(selectedDocumentId);
  };

  const visibleDocuments = useMemo(() => getVisibleDocumentsForUser(user, documents), [documents, user]);

  const filteredDocuments = useMemo(() => {
    if (!searchQuery.trim()) {
      return visibleDocuments;
    }

    const normalizedQuery = searchQuery.trim().toLowerCase();

    return visibleDocuments.filter((document) =>
      [
        document.id,
        document.fileName,
        document.docType,
        document.template,
        document.sectorLabel,
        document.ownerName,
        document.processingStatus,
        document.stage,
      ]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(normalizedQuery)),
    );
  }, [searchQuery, visibleDocuments]);

  const pendingDocuments = visibleDocuments.filter((document) => document.status === "pending");
  const approvedDocuments = visibleDocuments.filter((document) => document.status === "approved");
  const changeRequestedDocuments = visibleDocuments.filter((document) => document.status === "rejected");
  const mentorQueueDocuments = visibleDocuments.filter(
    (document) => document.processingStatus === "completed" && document.stage === "mentor_review" && document.status === "pending",
  );
  const adminQueueDocuments = visibleDocuments.filter(
    (document) => document.processingStatus === "completed" && document.stage === "admin_review" && document.status === "pending",
  );

  const tabs = isAdmin
    ? [
      { id: "overview", label: "Overview", icon: <LayoutDashboard size={14} /> },
      { id: "approvals", label: "Approvals", icon: <ShieldCheck size={14} /> },
      { id: "templates", label: "Templates", icon: <Layers size={14} /> },
      { id: "account", label: "Account", icon: <UserCircle2 size={14} /> },
    ]
    : isMentor
      ? [
        { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={14} /> },
        { id: "queue", label: "Mentor Queue", icon: <ShieldCheck size={14} /> },
        { id: "history", label: "History", icon: <FileText size={14} /> },
        { id: "account", label: "Account", icon: <UserCircle2 size={14} /> },
      ]
      : [
        { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={14} /> },
        { id: "history", label: "History", icon: <FileText size={14} /> },
        { id: "account", label: "Account", icon: <UserCircle2 size={14} /> },
      ];

  return (
    <div style={{ minHeight: "100vh", padding: "100px 24px 80px", position: "relative" }}>
      <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
        <ParallaxBlob
          x={72}
          y={-6}
          size={400}
          color={mode === "dark" ? "rgba(79,142,247,0.06)" : "rgba(37,99,235,0.05)"}
          speed={0.1}
        />
        <ParallaxBlob
          x={-8}
          y={50}
          size={340}
          color={mode === "dark" ? "rgba(155,109,255,0.05)" : "rgba(124,58,237,0.04)"}
          speed={0.14}
        />
      </div>

      <div style={{ maxWidth: 1120, margin: "0 auto", position: "relative", zIndex: 1 }}>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            borderRadius: 24,
            padding: "28px 28px 24px",
            background: theme.card,
            border: `1px solid ${theme.border}`,
            marginBottom: 24,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", gap: 18, flexWrap: "wrap" }}>
            <div>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "6px 12px",
                  borderRadius: 999,
                  background: theme.accentLo,
                  border: `1px solid ${theme.accent}33`,
                  color: theme.accent,
                  fontSize: 12,
                  fontWeight: 700,
                  marginBottom: 16,
                }}
              >
                {ROLE_LABELS[user.role]} Workspace
              </div>
              <h1 style={{ fontSize: "clamp(30px, 4vw, 48px)", color: theme.text, fontWeight: 800, letterSpacing: "-2px" }}>
                {isAdminLike ? "Operations Dashboard" : isMentor ? "Mentor Review Hub" : `${user.name.split(" ")[0]}'s Profile`}
              </h1>
              <p style={{ color: theme.textSec, fontSize: 15, marginTop: 10, maxWidth: 620 }}>
                {isAdminLike
                  ? "Review generated outputs, approve releases, and now manage sector-specific templates from the same control center."
                  : isMentor
                    ? "Guide founders by reviewing submitted requests, leaving mentor notes, and monitoring incubator-wide document readiness."
                    : "Track every generated document, search by document ID, and monitor approval status from one place."}
              </p>
            </div>

            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 10 }}>
              <div style={{ color: theme.text, fontSize: 15, fontWeight: 700 }}>{user.name}</div>
              <div style={{ color: theme.textSec, fontSize: 13 }}>{user.email}</div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {!isAdminLike && !isMentor && (
                  <button
                    onClick={() => setPage("upload")}
                    style={{
                      padding: "10px 16px",
                      borderRadius: 10,
                      border: "none",
                      background: theme.grad,
                      color: "#fff",
                      fontSize: 13,
                      fontWeight: 700,
                    }}
                  >
                    Create New Output
                  </button>
                )}
                <button
                  onClick={onLogout}
                  style={{
                    padding: "10px 16px",
                    borderRadius: 10,
                    border: `1px solid ${theme.border}`,
                    background: "transparent",
                    color: theme.text,
                    fontSize: 13,
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <LogOut size={14} /> Logout
                </button>
              </div>
            </div>
          </div>
        </motion.div>

        <div style={{ display: "flex", gap: 24, alignItems: "flex-start" }}>
          {isAdminLike && (
            <Sidebar theme={theme} activeTab={activeTab} setActiveTab={setActiveTab} userRole={user.role} />
          )}

          <div style={{ flex: 1, minWidth: 0 }}>
            {!isAdminLike && (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 24 }}>
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    style={{
                      padding: "10px 16px",
                      borderRadius: 12,
                      border: `1px solid ${activeTab === tab.id ? `${theme.accent}55` : theme.border}`,
                      background: activeTab === tab.id ? theme.accentLo : theme.card,
                      color: activeTab === tab.id ? theme.accent : theme.textSec,
                      fontSize: 13,
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    {tab.icon}
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            {(selectedDocumentId || detailLoading) && (
              <div style={{ marginBottom: 24 }}>
                <DocumentDetailPanel
                  document={selectedDocumentDetail}
                  theme={theme}
                  user={user}
                  loading={detailLoading}
                  onClose={() => {
                    setSelectedDocumentId(null);
                    setSelectedDocumentDetail(null);
                  }}
                  onRefresh={refreshSelectedDocument}
                  onComment={onWorkflowComment}
                  onRollbackVersion={onRollbackVersion}
                />
              </div>
            )}

            {!isAdminLike && activeTab === "dashboard" && (
              <div style={{ display: "grid", gap: 22 }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
                  <MetricCard
                    theme={theme}
                    label="TOTAL OUTPUTS"
                    value={visibleDocuments.length}
                    helper="All documents generated from this account."
                    color={theme.text}
                  />
                  <MetricCard
                    theme={theme}
                    label="APPROVED"
                    value={approvedDocuments.length}
                    helper="Outputs already cleared by the administrator."
                    color={theme.success}
                  />
                  <MetricCard
                    theme={theme}
                    label="PENDING"
                    value={pendingDocuments.length}
                    helper={isMentor ? "Requests currently moving through the incubator workflow." : "Requests still waiting in the approval queue."}
                    color={theme.accent}
                  />
                  <MetricCard
                    theme={theme}
                    label={isMentor ? "MENTOR QUEUE" : "CHANGES REQUESTED"}
                    value={isMentor ? mentorQueueDocuments.length : changeRequestedDocuments.length}
                    helper={isMentor ? "Submitted documents ready for mentor review." : "Outputs that need another pass before release."}
                    color={theme.warning}
                  />
                </div>

                <div style={{ display: "grid", gap: 16 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
                    <div>
                      <div style={{ fontSize: 20, fontWeight: 800, color: theme.text }}>Recent tracked outputs</div>
                      <div style={{ color: theme.textSec, fontSize: 13, marginTop: 4 }}>
                        Every generated file receives a sector-aware tracking ID.
                      </div>
                    </div>
                    <SearchInput
                      theme={theme}
                      value={searchQuery}
                      onChange={setSearchQuery}
                      placeholder="Search by document ID, sector, file name..."
                    />
                  </div>

                  <DocumentList
                    documents={filteredDocuments.slice(0, 5)}
                    theme={theme}
                    emptyText={
                      isMentor
                        ? "No document history is available yet for mentor review."
                        : "No document history found yet. Generate your first output from the upload page."
                    }
                    onInspectDocument={loadDocumentDetail}
                    onDownloadCurrent={onDownloadCurrent}
                    onResubmitDocument={onResubmitDocument}
                  />
                </div>
              </div>
            )}

            {isMentor && activeTab === "queue" && (
              <div style={{ display: "grid", gap: 16 }}>
                <SearchInput
                  theme={theme}
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="Search by tracking ID, founder, sector, or document type..."
                />
                <DocumentList
                  documents={filteredDocuments.filter((document) => mentorQueueDocuments.some((entry) => entry.backendId === document.backendId))}
                  theme={theme}
                  emptyText="No submitted requests are currently waiting for mentor guidance."
                  canReview
                  userRole={user.role}
                  onStatusChange={onStatusChange}
                  onMentorReview={onMentorReview}
                  onInspectDocument={loadDocumentDetail}
                  onDownloadCurrent={onDownloadCurrent}
                />
              </div>
            )}

            {!isAdminLike && activeTab === "history" && (
              <div style={{ display: "grid", gap: 16 }}>
                <SearchInput
                  theme={theme}
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="Search any tracked request by ID, template, or sector..."
                />
                <DocumentList
                  documents={filteredDocuments}
                  theme={theme}
                  emptyText="No matching request found. Try searching with a tracking ID like TECH-0001."
                  onInspectDocument={loadDocumentDetail}
                  onDownloadCurrent={onDownloadCurrent}
                  onResubmitDocument={onResubmitDocument}
                />
              </div>
            )}

            {isAdminLike && activeTab === "overview" && (
              <div style={{ display: "grid", gap: 22 }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
                  <MetricCard
                    theme={theme}
                    label="TOTAL REQUESTS"
                    value={visibleDocuments.length}
                    helper="Every tracked output across all sectors."
                    color={theme.text}
                  />
                  <MetricCard
                    theme={theme}
                    label="PENDING APPROVALS"
                    value={adminQueueDocuments.length}
                    helper="Requests still waiting for an administrator action."
                    color={theme.accent}
                  />
                  <MetricCard
                    theme={theme}
                    label="APPROVED RELEASES"
                    value={approvedDocuments.length}
                    helper="Outputs that are ready for user follow-up."
                    color={theme.success}
                  />
                  <MetricCard
                    theme={theme}
                    label="SECTOR TEMPLATES"
                    value={adminTemplates.length || templates.length}
                    helper="Admin-managed templates available inside the upload flow."
                    color={theme.violet}
                  />
                </div>

                <DocumentList
                  documents={adminQueueDocuments.slice(0, 5)}
                  theme={theme}
                  emptyText="No pending approvals right now. New requests will appear here automatically."
                  canReview
                  userRole={user.role}
                  onStatusChange={onStatusChange}
                  onInspectDocument={loadDocumentDetail}
                  onDownloadCurrent={onDownloadCurrent}
                />
              </div>
            )}

            {isAdminLike && activeTab === "approvals" && (
              <div style={{ display: "grid", gap: 16 }}>
                <SearchInput
                  theme={theme}
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="Search by tracking ID, founder name, sector, or template..."
                />
                <DocumentList
                  documents={filteredDocuments}
                  theme={theme}
                  emptyText="No matching output found in the admin approval queue."
                  canReview
                  userRole={user.role}
                  onStatusChange={onStatusChange}
                  onInspectDocument={loadDocumentDetail}
                  onDownloadCurrent={onDownloadCurrent}
                />
              </div>
            )}

            {isAdminLike && activeTab === "templates" && (
              <TemplateManager
                theme={theme}
                templates={adminTemplates.length ? adminTemplates : templates}
                onTemplateCreate={onTemplateCreate}
                onTemplateDelete={onTemplateDelete}
              />
            )}

            {isAdminLike && activeTab === "mentor" && (
              <MentorAssignmentManager
                theme={theme}
                founders={adminUsers.founders}
                mentors={adminUsers.mentors}
                onAssignMentor={onAssignMentor}
              />
            )}

            {isAdmin && activeTab === "administratives" && (
              <div style={{ display: "grid", gap: 24 }}>
                <AdministrativesPanel
                  theme={theme}
                  users={[...(adminUsers.founders || []), ...(adminUsers.mentors || []), ...(adminUsers.admins || []), ...(adminUsers.administratives || [])]}
                  onUserUpdated={onAdminUsersUpdated}
                />
                <SignatureManager theme={theme} user={user} onUploadSignature={onUploadSignature} />
              </div>
            )}

            {isAdminLike && activeTab === "account" && (
              <div style={{ display: "grid", gap: 24 }}>
                <div
                  style={{
                    borderRadius: 18,
                    padding: "22px 22px",
                    background: theme.card,
                    border: `1px solid ${theme.border}`,
                    display: "grid",
                    gap: 16,
                  }}
                >
                  <div style={{ fontSize: 20, fontWeight: 800, color: theme.text }}>Administrative Snapshot</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
                    <div>
                      <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>NAME</div>
                      <div style={{ color: theme.text, fontSize: 14, marginTop: 6 }}>{user.name}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>EMAIL</div>
                      <div style={{ color: theme.text, fontSize: 14, marginTop: 6 }}>{user.email}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>ROLE</div>
                      <div style={{ color: theme.text, fontSize: 14, marginTop: 6 }}>{ROLE_LABELS[user.role]}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>QUEUE FOCUS</div>
                      <div style={{ color: theme.text, fontSize: 14, marginTop: 6 }}>
                        {dashboard?.role_highlights?.focus || "Review founder approvals and manage sector templates."}
                      </div>
                    </div>
                  </div>
                </div>
                <SignatureManager theme={theme} user={user} onUploadSignature={onUploadSignature} />
              </div>
            )}

            {!isAdminLike && activeTab === "account" && (
              <div style={{ display: "grid", gap: 16 }}>
                <div
                  style={{
                    borderRadius: 18,
                    padding: "22px 22px",
                    background: theme.card,
                    border: `1px solid ${theme.border}`,
                    display: "grid",
                    gap: 16,
                  }}
                >
                  <div style={{ fontSize: 20, fontWeight: 800, color: theme.text }}>Account Snapshot</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
                    <div>
                      <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>NAME</div>
                      <div style={{ color: theme.text, fontSize: 14, marginTop: 6 }}>{user.name}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>EMAIL</div>
                      <div style={{ color: theme.text, fontSize: 14, marginTop: 6 }}>{user.email}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>ROLE</div>
                      <div style={{ color: theme.text, fontSize: 14, marginTop: 6 }}>{ROLE_LABELS[user.role]}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>BACKEND MODE</div>
                      <div style={{ color: theme.text, fontSize: 14, marginTop: 6 }}>FastAPI + SQLite + RAG-backed workflows</div>
                    </div>
                    {!isAdminLike && !isMentor && (
                      <div>
                        <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>ASSIGNED MENTOR</div>
                        <div style={{ color: theme.text, fontSize: 14, marginTop: 6 }}>{user.assignedMentorName || "Not assigned yet"}</div>
                      </div>
                    )}
                    {isAdminLike && (
                      <div>
                        <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>E-SIGNATURE</div>
                        <div style={{ color: theme.text, fontSize: 14, marginTop: 6 }}>{user.hasSignature ? "Uploaded and ready" : "Upload required before final approval"}</div>
                      </div>
                    )}
                  </div>
                </div>

                <div
                  style={{
                    borderRadius: 18,
                    padding: "22px 22px",
                    background: theme.card,
                    border: `1px solid ${theme.border}`,
                    display: "grid",
                    gap: 12,
                  }}
                >
                  <div style={{ fontSize: 18, fontWeight: 800, color: theme.text }}>Workflow Notes</div>
                  <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                    <LayoutDashboard size={18} color={theme.accent} style={{ marginTop: 2 }} />
                    <div style={{ color: theme.textSec, fontSize: 14 }}>
                      Every generated output gets a unique tracking ID using a sector code like TECH, LEGAL, MFG, or FIN.
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                    <Clock3 size={18} color={theme.warning} style={{ marginTop: 2 }} />
                    <div style={{ color: theme.textSec, fontSize: 14 }}>
                      Founders and mentors see live status updates, while administrators manage approvals and sector templates from the same backend dataset.
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                    <FileCheck size={18} color={theme.success} style={{ marginTop: 2 }} />
                    <div style={{ color: theme.textSec, fontSize: 14 }}>
                      Every upload, validation result, workflow action, and version rollback is stored in the backend with audit history.
                    </div>
                  </div>
                  {isAdminLike && (
                    <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                      <CheckCircle2 size={18} color={theme.violet} style={{ marginTop: 2 }} />
                      <div style={{ color: theme.textSec, fontSize: 14 }}>
                        Sector templates added from the Templates tab are instantly available in the upload flow for all users.
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
