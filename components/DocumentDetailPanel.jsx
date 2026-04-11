import { motion } from "framer-motion";
import { Clock3, MessageSquare, RotateCcw, ShieldCheck, Sparkles, X } from "lucide-react";
import { downloadDocumentVersion, downloadGeneratedDocument } from "../lib/localDb";

function formatDate(dateValue) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(dateValue));
}

function collectInsightItems(insights = {}) {
  return [
    ...(insights.cost_optimization || []),
    ...(insights.missing_clauses || []),
    ...(insights.improvement_tips || []),
  ];
}

export default function DocumentDetailPanel({
  document,
  theme,
  user,
  loading = false,
  onClose,
  onRefresh,
  onComment,
  onRollbackVersion,
}) {
  if (!document && !loading) {
    return null;
  }

  const insightItems = collectInsightItems(document?.insights);
  const workflowHistory = document?.workflowHistory || [];
  const versionHistory = document?.versionHistory || [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        borderRadius: 20,
        padding: "22px 22px",
        background: theme.card,
        border: `1px solid ${theme.border}`,
        display: "grid",
        gap: 18,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>DOCUMENT DETAIL</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: theme.text, marginTop: 6 }}>
            {loading ? "Loading..." : document?.id}
          </div>
          {!loading && document && (
            <div style={{ color: theme.textSec, fontSize: 13, marginTop: 6 }}>
              {document.docType} · {document.template} · v{document.version}
            </div>
          )}
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {document && (user.role === "administrator" || user.role === "mentor") && (
            <button
              onClick={async () => {
                const note = window.prompt("Add a workflow comment for this document:");
                if (note?.trim()) {
                  await onComment?.(document.backendId, note.trim());
                  await onRefresh?.();
                }
              }}
              style={{
                padding: "10px 14px",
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
              <MessageSquare size={14} />
              Add Comment
            </button>
          )}
          <button
            onClick={onClose}
            style={{
              padding: "10px 14px",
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
            <X size={14} />
            Close
          </button>
        </div>
      </div>

      {document && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
            <div style={{ borderRadius: 14, padding: "14px 16px", background: theme.bgAlt, border: `1px solid ${theme.border}` }}>
              <div style={{ fontSize: 10, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>WORKFLOW STATE</div>
              <div style={{ color: theme.text, fontSize: 15, fontWeight: 700, marginTop: 6 }}>
                {document.stage} · {document.status}
              </div>
            </div>
            <div style={{ borderRadius: 14, padding: "14px 16px", background: theme.bgAlt, border: `1px solid ${theme.border}` }}>
              <div style={{ fontSize: 10, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>PROCESSING</div>
              <div style={{ color: theme.text, fontSize: 15, fontWeight: 700, marginTop: 6 }}>{document.processingStatus}</div>
            </div>
            <div style={{ borderRadius: 14, padding: "14px 16px", background: theme.bgAlt, border: `1px solid ${theme.border}` }}>
              <div style={{ fontSize: 10, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>TEMPLATE</div>
              <div style={{ color: theme.text, fontSize: 15, fontWeight: 700, marginTop: 6 }}>{document.template}</div>
              {!!document.templateSourceFilename && (
                <div style={{ color: theme.textSec, fontSize: 12, marginTop: 6 }}>{document.templateSourceFilename}</div>
              )}
            </div>
            <div style={{ borderRadius: 14, padding: "14px 16px", background: theme.bgAlt, border: `1px solid ${theme.border}` }}>
              <div style={{ fontSize: 10, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>LAST UPDATED</div>
              <div style={{ color: theme.text, fontSize: 15, fontWeight: 700, marginTop: 6 }}>{formatDate(document.updatedAt)}</div>
            </div>
            <div style={{ borderRadius: 14, padding: "14px 16px", background: theme.bgAlt, border: `1px solid ${theme.border}` }}>
              <div style={{ fontSize: 10, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>CURRENT HOLDER</div>
              <div style={{ color: theme.text, fontSize: 15, fontWeight: 700, marginTop: 6 }}>
                {document.currentHolder?.label || "Founder"}
              </div>
            </div>
            <div style={{ borderRadius: 14, padding: "14px 16px", background: theme.bgAlt, border: `1px solid ${theme.border}` }}>
              <div style={{ fontSize: 10, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>ASSIGNED MENTOR</div>
              <div style={{ color: theme.text, fontSize: 15, fontWeight: 700, marginTop: 6 }}>
                {document.assignedMentorName || "Not assigned"}
              </div>
            </div>
          </div>

          {document.generatedFilename && (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                onClick={() =>
                  downloadGeneratedDocument(
                    document.backendId,
                    document.generatedFilename || `${document.id.toLowerCase()}-current.docx`,
                  )
                }
                style={{
                  padding: "10px 14px",
                  borderRadius: 10,
                  border: `1px solid ${theme.border}`,
                  background: "transparent",
                  color: theme.text,
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                {document.status === "approved" ? "Download Approved DOCX" : "Download Current Unsigned DOCX"}
              </button>
            </div>
          )}

          {!!insightItems.length && (
            <div style={{ borderRadius: 16, padding: "18px 18px", background: `${theme.violet}12`, border: `1px solid ${theme.violet}22`, display: "grid", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, color: theme.violet, fontWeight: 800, fontSize: 13 }}>
                <Sparkles size={15} />
                AI Suggestions
              </div>
              {document.insights?.summary && (
                <div style={{ color: theme.text, fontSize: 13, lineHeight: 1.6 }}>{document.insights.summary}</div>
              )}
              {insightItems.map((item) => (
                <div key={item} style={{ color: theme.textSec, fontSize: 13, lineHeight: 1.6 }}>
                  {item}
                </div>
              ))}
            </div>
          )}

          {(document.validation?.errors?.length || document.validation?.warnings?.length) > 0 && (
            <div style={{ display: "grid", gap: 10 }}>
              {!!document.validation?.errors?.length && (
                <div style={{ borderRadius: 14, padding: "14px 16px", background: theme.dangerLo, border: `1px solid ${theme.danger}22` }}>
                  <div style={{ color: theme.danger, fontWeight: 800, fontSize: 12, marginBottom: 8 }}>Validation Errors</div>
                  {document.validation.errors.map((item) => (
                    <div key={item} style={{ color: theme.textSec, fontSize: 13, lineHeight: 1.6 }}>
                      {item}
                    </div>
                  ))}
                </div>
              )}
              {!!document.validation?.warnings?.length && (
                <div style={{ borderRadius: 14, padding: "14px 16px", background: `${theme.warning}14`, border: `1px solid ${theme.warning}22` }}>
                  <div style={{ color: theme.warning, fontWeight: 800, fontSize: 12, marginBottom: 8 }}>Warnings</div>
                  {document.validation.warnings.map((item) => (
                    <div key={item} style={{ color: theme.textSec, fontSize: 13, lineHeight: 1.6 }}>
                      {item}
                    </div>
                  ))}
                </div>
              )}
              {!!document.validation?.suggestions?.length && (
                <div style={{ borderRadius: 14, padding: "14px 16px", background: theme.accentLo, border: `1px solid ${theme.accent}22` }}>
                  <div style={{ color: theme.accent, fontWeight: 800, fontSize: 12, marginBottom: 8 }}>Suggestions</div>
                  {document.validation.suggestions.map((item) => (
                    <div key={item} style={{ color: theme.textSec, fontSize: 13, lineHeight: 1.6 }}>
                      {item}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {!!document.latestFeedbackNote && (
            <div style={{ borderRadius: 14, padding: "14px 16px", background: theme.accentLo, border: `1px solid ${theme.accent}22` }}>
              <div style={{ color: theme.accent, fontWeight: 800, fontSize: 12, marginBottom: 8 }}>Latest Reviewer Feedback</div>
              <div style={{ color: theme.text, fontSize: 13, lineHeight: 1.7 }}>{document.latestFeedbackNote}</div>
            </div>
          )}

          <div style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, color: theme.text, fontWeight: 800 }}>
              <Clock3 size={15} />
              Workflow Timeline
            </div>
            <div style={{ display: "grid", gap: 10 }}>
              {workflowHistory.map((entry) => (
                <div key={entry.id} style={{ borderRadius: 14, padding: "14px 16px", background: theme.bgAlt, border: `1px solid ${theme.border}` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                    <div style={{ color: theme.text, fontSize: 14, fontWeight: 700 }}>
                      {humanize(entry.action)} · {entry.stage}
                    </div>
                    <div style={{ color: theme.textMut, fontSize: 12 }}>{formatDate(entry.changedAt)}</div>
                  </div>
                  <div style={{ color: theme.textSec, fontSize: 13, marginTop: 6 }}>
                    {entry.changedByName} · {entry.actorRole}
                  </div>
                  {!!entry.notes && <div style={{ color: theme.text, fontSize: 13, marginTop: 8, lineHeight: 1.6 }}>{entry.notes}</div>}
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, color: theme.text, fontWeight: 800 }}>
              <ShieldCheck size={15} />
              Version History
            </div>
            <div style={{ display: "grid", gap: 10 }}>
              {versionHistory.map((entry) => (
                <div key={entry.id} style={{ borderRadius: 14, padding: "14px 16px", background: theme.bgAlt, border: `1px solid ${theme.border}` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                    <div style={{ color: theme.text, fontSize: 14, fontWeight: 700 }}>
                      Version {entry.versionNumber} · {humanize(entry.action)}
                    </div>
                    <div style={{ color: theme.textMut, fontSize: 12 }}>{formatDate(entry.createdAt)}</div>
                  </div>
                  <div style={{ color: theme.textSec, fontSize: 13, marginTop: 6 }}>
                    {entry.editedByName}
                  </div>
                  {!!entry.changesSummary.length && (
                    <div style={{ display: "grid", gap: 6, marginTop: 10 }}>
                      {entry.changesSummary.map((summaryLine) => (
                        <div key={summaryLine} style={{ color: theme.textSec, fontSize: 13, lineHeight: 1.6 }}>
                          {summaryLine}
                        </div>
                      ))}
                    </div>
                  )}
                  {user.role === "administrator" && entry.versionNumber !== document.version && (
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
                      <button
                        onClick={async () => {
                          const note = window.prompt(`Rollback ${document.id} to version ${entry.versionNumber}? Add an optional audit note:`);
                          if (note !== null) {
                            await onRollbackVersion?.(document.backendId, entry.versionNumber, note.trim());
                            await onRefresh?.();
                          }
                        }}
                        style={{
                          padding: "9px 13px",
                          borderRadius: 10,
                          border: `1px solid ${theme.border}`,
                          background: "transparent",
                          color: theme.text,
                          fontSize: 13,
                          fontWeight: 600,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <RotateCcw size={14} />
                        Rollback to This Version
                      </button>
                      {!!entry.generatedFilename && (
                        <button
                          onClick={() =>
                            downloadDocumentVersion(
                              document.backendId,
                              entry.versionNumber,
                              entry.generatedFilename || `${document.id.toLowerCase()}-v${entry.versionNumber}.docx`,
                            )
                          }
                          style={{
                            padding: "9px 13px",
                            borderRadius: 10,
                            border: `1px solid ${theme.border}`,
                            background: "transparent",
                            color: theme.text,
                            fontSize: 13,
                            fontWeight: 600,
                          }}
                        >
                          Download Version DOCX
                        </button>
                      )}
                    </div>
                  )}
                  {user.role !== "administrator" && !!entry.generatedFilename && (
                    <button
                      onClick={() =>
                        downloadDocumentVersion(
                          document.backendId,
                          entry.versionNumber,
                          entry.generatedFilename || `${document.id.toLowerCase()}-v${entry.versionNumber}.docx`,
                        )
                      }
                      style={{
                        marginTop: 12,
                        padding: "9px 13px",
                        borderRadius: 10,
                        border: `1px solid ${theme.border}`,
                        background: "transparent",
                        color: theme.text,
                        fontSize: 13,
                        fontWeight: 600,
                      }}
                    >
                      Download Version DOCX
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </motion.div>
  );
}

function humanize(value) {
  return String(value || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}
