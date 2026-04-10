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
} from "lucide-react";
import { SECTORS } from "../data/sectors";
import ParallaxBlob from "../components/ParallaxBlob";
import {
  DOCUMENT_STATUSES,
  ROLE_LABELS,
  getStatusMeta,
  getVisibleDocumentsForUser,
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

function DocumentList({ documents, theme, emptyText, canReview, onStatusChange }) {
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
                <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>STATUS NOTE</div>
                <div style={{ fontSize: 13, color: theme.text, marginTop: 5 }}>{document.approvalNote}</div>
              </div>
            </div>

            {canReview && (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  onClick={() => onStatusChange(document.id, "approved")}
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
                  Approve Output
                </button>
                <button
                  onClick={() => onStatusChange(document.id, "changes_requested")}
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
                  Request Changes
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function TemplateManager({ theme, templates, onTemplateCreate }) {
  const [templateForm, setTemplateForm] = useState({
    sectorKey: SECTORS[0].key,
    name: "",
  });
  const [templateMessage, setTemplateMessage] = useState(null);

  const groupedTemplates = useMemo(
    () =>
      SECTORS.map((sector) => ({
        sector,
        templates: templates.filter((template) => template.sectorKey === sector.key),
      })),
    [templates],
  );

  const handleSubmit = () => {
    const result = onTemplateCreate(templateForm);

    if (!result.ok) {
      setTemplateMessage({ type: "error", text: result.error });
      return;
    }

    setTemplateMessage({
      type: "success",
      text: `${result.template.name} has been added for the ${result.template.sectorLabel} sector.`,
    });
    setTemplateForm((currentForm) => ({ ...currentForm, name: "" }));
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

        <div style={{ display: "grid", gridTemplateColumns: "minmax(180px, 220px) 1fr auto", gap: 12 }}>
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

          <button
            onClick={handleSubmit}
            style={{
              padding: "12px 18px",
              borderRadius: 12,
              border: "none",
              background: theme.grad,
              color: "#fff",
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            Add Template
          </button>
        </div>

        {templateMessage && (
          <div
            style={{
              borderRadius: 12,
              padding: "12px 14px",
              background: templateMessage.type === "success" ? theme.successLo : theme.dangerLo,
              border: `1px solid ${
                templateMessage.type === "success" ? `${theme.success}44` : `${theme.danger}44`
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
                    }}
                  >
                    <div style={{ fontSize: 14, fontWeight: 800, color: theme.text }}>{template.name}</div>
                    <div style={{ color: theme.textSec, fontSize: 12, marginTop: 8 }}>
                      Added by {template.createdByName} on {formatDate(template.createdAt)}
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

export default function ProfilePage({
  mode,
  user,
  documents,
  templates,
  setPage,
  onLogout,
  onStatusChange,
  onTemplateCreate,
}) {
  const theme = getTheme(mode);
  const isAdmin = user.role === "administrator";
  const [activeTab, setActiveTab] = useState(isAdmin ? "approvals" : "dashboard");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    setActiveTab(isAdmin ? "approvals" : "dashboard");
    setSearchQuery("");
  }, [isAdmin, user.id]);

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
      ]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(normalizedQuery)),
    );
  }, [searchQuery, visibleDocuments]);

  const pendingDocuments = visibleDocuments.filter((document) => document.status === "pending_review");
  const approvedDocuments = visibleDocuments.filter((document) => document.status === "approved");
  const changeRequestedDocuments = visibleDocuments.filter(
    (document) => document.status === "changes_requested",
  );

  const tabs = isAdmin
    ? [
        { id: "overview", label: "Overview", icon: <LayoutDashboard size={14} /> },
        { id: "approvals", label: "Approvals", icon: <ShieldCheck size={14} /> },
        { id: "templates", label: "Templates", icon: <Layers size={14} /> },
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
                {isAdmin ? "Operations Dashboard" : `${user.name.split(" ")[0]}'s Profile`}
              </h1>
              <p style={{ color: theme.textSec, fontSize: 15, marginTop: 10, maxWidth: 620 }}>
                {isAdmin
                  ? "Review generated outputs, approve releases, and now manage sector-specific templates from the same control center."
                  : "Track every generated document, search by document ID, and monitor approval status from one place."}
              </p>
            </div>

            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 10 }}>
              <div style={{ color: theme.text, fontSize: 15, fontWeight: 700 }}>{user.name}</div>
              <div style={{ color: theme.textSec, fontSize: 13 }}>{user.email}</div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {!isAdmin && (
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

        {!isAdmin && activeTab === "dashboard" && (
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
                helper="Requests still waiting in the approval queue."
                color={theme.accent}
              />
              <MetricCard
                theme={theme}
                label="CHANGES REQUESTED"
                value={changeRequestedDocuments.length}
                helper="Outputs that need another pass before release."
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
                emptyText="No document history found yet. Generate your first output from the upload page."
              />
            </div>
          </div>
        )}

        {!isAdmin && activeTab === "history" && (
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
            />
          </div>
        )}

        {isAdmin && activeTab === "overview" && (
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
                value={pendingDocuments.length}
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
                value={templates.length}
                helper="Admin-managed templates available inside the upload flow."
                color={theme.violet}
              />
            </div>

            <DocumentList
              documents={pendingDocuments.slice(0, 5)}
              theme={theme}
              emptyText="No pending approvals right now. New requests will appear here automatically."
              canReview
              onStatusChange={onStatusChange}
            />
          </div>
        )}

        {isAdmin && activeTab === "approvals" && (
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
              onStatusChange={onStatusChange}
            />
          </div>
        )}

        {isAdmin && activeTab === "templates" && (
          <TemplateManager theme={theme} templates={templates} onTemplateCreate={onTemplateCreate} />
        )}

        {activeTab === "account" && (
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
                  <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>LOCAL PROTOTYPE STORAGE</div>
                  <div style={{ color: theme.text, fontSize: 14, marginTop: 6 }}>Saved in browser local storage for now.</div>
                </div>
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
                  Founders and mentors see live status updates, while administrators manage approvals and sector templates from the same local dataset.
                </div>
              </div>
              <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                <FileCheck size={18} color={theme.success} style={{ marginTop: 2 }} />
                <div style={{ color: theme.textSec, fontSize: 14 }}>
                  This is still a frontend prototype, so the browser is acting as the temporary database until backend APIs are added.
                </div>
              </div>
              {isAdmin && (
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
  );
}
