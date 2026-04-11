import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  CheckCircle,
  ChevronRight,
  Cpu,
  Download,
  Edit3,
  Eye,
  FileCheck,
  FileText,
  Layers,
  Loader,
  Lock,
  Sparkles,
  Upload,
} from "lucide-react";
import AiChatPanel from "../components/AiChatPanel";
import ParallaxBlob from "../components/ParallaxBlob";
import { SECTORS } from "../data/sectors";
import {
  downloadGeneratedDocument,
  generateTrackedDocument,
  listAvailableTemplates,
  requestAiAutoFix,
  uploadSourceDocument,
  waitForDocumentProcessing,
} from "../lib/localDb";
import { getTheme } from "../theme";

const SUPPORTED_EXTENSIONS = [".pdf", ".docx"];

function isSupportedFile(file) {
  const fileName = file?.name?.toLowerCase() ?? "";
  return SUPPORTED_EXTENSIONS.some((extension) => fileName.endsWith(extension));
}

function collectInsightItems(insights = {}) {
  return [
    ...(insights.cost_optimization || []),
    ...(insights.missing_clauses || []),
    ...(insights.improvement_tips || []),
  ];
}

function denormalizeFieldsForEditor(extractedData = {}) {
  const entries = Object.entries(extractedData || {});
  if (!entries.length) {
    return { "Company Name": "", Service: "", Amount: "", Date: "", "Payment Terms": "" };
  }
  return entries.reduce((accumulator, [key, value]) => {
    accumulator[key.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase())] = value;
    return accumulator;
  }, {});
}

function normalizeEditorFields(fields = {}) {
  return Object.entries(fields || {}).reduce((accumulator, [key, value]) => {
    const normalizedKey = String(key).trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    if (normalizedKey) {
      accumulator[normalizedKey] = value;
    }
    return accumulator;
  }, {});
}

function collectValidationIssues(validation = {}) {
  return [...(validation.errors || []), ...(validation.warnings || [])];
}

function buildValidationPrompt(errorMessage, validation = {}) {
  const lines = [errorMessage];
  if (validation.errors?.length) {
    lines.push("", "Errors:");
    validation.errors.slice(0, 5).forEach((item) => lines.push(`- ${item}`));
  }
  if (validation.warnings?.length) {
    lines.push("", "Warnings:");
    validation.warnings.slice(0, 3).forEach((item) => lines.push(`- ${item}`));
  }
  lines.push("", "Do you want to force generation anyway?");
  return lines.join("\n");
}

function SectorCard({ sector, selected, mode, theme, onClick }) {
  return (
    <motion.button
      whileHover={{ scale: 1.02, y: -2 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      style={{
        padding: "18px 18px",
        borderRadius: 16,
        border: `1.5px solid ${selected ? theme.accent : theme.border}`,
        background: selected ? theme.accentLo : mode === "dark" ? "#ffffff04" : "#f8fbff",
        textAlign: "left",
        display: "grid",
        gap: 10,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: selected ? theme.accent : theme.text }}>{sector.label}</div>
        <div
          style={{
            padding: "4px 8px",
            borderRadius: 999,
            background: selected ? `${theme.accent}18` : `${theme.textMut}11`,
            color: selected ? theme.accent : theme.textMut,
            fontSize: 11,
            fontWeight: 800,
          }}
        >
          {sector.code}
        </div>
      </div>
      <div style={{ color: theme.textSec, fontSize: 13, lineHeight: 1.6 }}>{sector.description}</div>
    </motion.button>
  );
}

export default function UploadPage({
  mode,
  user,
  sectorTemplates = [],
  setPage,
  onDocumentCreated,
  resumeDocument = null,
  onResumeConsumed,
}) {
  const theme = getTheme(mode);
  const [stage, setStage] = useState("idle");
  const [dragActive, setDragActive] = useState(false);
  const [fileName, setFileName] = useState("");
  const [procStep, setProcStep] = useState(0);
  const [fields, setFields] = useState({});
  const [sectorKey, setSectorKey] = useState("");
  const [template, setTemplate] = useState("");
  const [editMode, setEditMode] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [currentDocument, setCurrentDocument] = useState(null);
  const [processingDocId, setProcessingDocId] = useState(null);
  const [availableTemplates, setAvailableTemplates] = useState([]);
  const [failedThumbnailIds, setFailedThumbnailIds] = useState({});
  const [aiFixing, setAiFixing] = useState(false);
  const [aiFixChanges, setAiFixChanges] = useState([]);
  const [aiFixedFields, setAiFixedFields] = useState([]);
  const inputRef = useRef(null);
  const processingRef = useRef({ intervalId: null, completionId: null });

  const templateOptions = useMemo(() => {
    return availableTemplates.map((entry) => ({
      id: entry.id,
      name: entry.name,
      source: entry.metadata?.default ? "base" : "admin",
      description: `${entry.documentTypeLabel} · ${entry.sectorLabel} · v${entry.version}`,
      documentType: entry.documentType,
      documentTypeLabel: entry.documentTypeLabel,
      thumbnailUrl: entry.thumbnailUrl,
    }));
  }, [availableTemplates]);

  const normalizedEditorFields = useMemo(() => normalizeEditorFields(fields), [fields]);
  const validationIssues = useMemo(() => collectValidationIssues(currentDocument?.validation || {}), [currentDocument?.validation]);
  const missingFieldKeys = useMemo(
    () => new Set((currentDocument?.validation?.missing_fields || []).map((field) => String(field || "").toLowerCase())),
    [currentDocument?.validation?.missing_fields],
  );
  const fixedFieldKeys = useMemo(() => new Set(aiFixedFields), [aiFixedFields]);

  const procSteps = [
    { label: "Parsing document structure...", icon: <FileText size={14} />, color: theme.accent },
    { label: "Running RAG extraction pipeline...", icon: <Cpu size={14} />, color: theme.violet },
    { label: "Mapping to schema...", icon: <Layers size={14} />, color: theme.teal },
    { label: "Preparing tracked output...", icon: <FileCheck size={14} />, color: theme.success },
  ];

  useEffect(() => {
    return () => {
      if (processingRef.current.intervalId) {
        clearInterval(processingRef.current.intervalId);
      }

      if (processingRef.current.completionId) {
        clearTimeout(processingRef.current.completionId);
      }
    };
  }, []);

  const clearProcessingTimers = () => {
    if (processingRef.current.intervalId) {
      clearInterval(processingRef.current.intervalId);
      processingRef.current.intervalId = null;
    }

    if (processingRef.current.completionId) {
      clearTimeout(processingRef.current.completionId);
      processingRef.current.completionId = null;
    }
  };

  const loadTemplatesForSector = async (nextSectorKey, preferredTemplateId = null) => {
    const resolvedTemplates = await listAvailableTemplates({ sectorKey: nextSectorKey });
    setAvailableTemplates(resolvedTemplates);
    setFailedThumbnailIds({});
    if (preferredTemplateId && resolvedTemplates.some((entry) => entry.id === preferredTemplateId)) {
      setTemplate(String(preferredTemplateId));
    }
    return resolvedTemplates;
  };

  const startProcessing = async (file) => {
    clearProcessingTimers();
    setUploadError("");
    setFileName(file.name);
    setFields({});
    setSectorKey("");
    setTemplate("");
    setEditMode(false);
    setPreviewOpen(false);
    setCurrentDocument(null);
    setProcessingDocId(null);
    setAvailableTemplates([]);
    setFailedThumbnailIds({});
    setAiFixChanges([]);
    setAiFixedFields([]);
    setAiFixing(false);
    setStage("processing");
    setProcStep(0);

    let stepIndex = 0;
    processingRef.current.intervalId = window.setInterval(() => {
      stepIndex = Math.min(stepIndex + 1, procSteps.length);
      setProcStep(stepIndex);
    }, 900);

    const uploadResult = await uploadSourceDocument({ file });
    if (!uploadResult.ok) {
      clearProcessingTimers();
      setStage("idle");
      setUploadError(uploadResult.error);
      return;
    }

    setProcessingDocId(uploadResult.document.doc_id);

    try {
      const workflow = await waitForDocumentProcessing(uploadResult.document.doc_id);
      clearProcessingTimers();
      setProcStep(procSteps.length);
      if (workflow.processing_status === "failed") {
        setStage("idle");
        setUploadError(workflow.processing_error || "Document processing failed.");
        return;
      }
      processingRef.current.completionId = window.setTimeout(() => {
        setStage("extracted");
        setFields(denormalizeFieldsForEditor(workflow.extracted_data || {}));
        setAiFixChanges([]);
        setAiFixedFields([]);
        setAiFixing(false);
        setCurrentDocument({
          backendId: workflow.doc_id,
          id: workflow.tracking_id || `REQ-${String(workflow.doc_id).padStart(4, "0")}`,
          sectorLabel: workflow.sector_label || "Pending Sector",
          sectorKey: workflow.sector_key || "",
          docTypeKey: workflow.document_type || "",
          docType: workflow.document_type || "Document",
          template: workflow.template_name || "Template Pending",
          templateId: workflow.template_id ?? null,
          statusLabel: workflow.status === "approved" ? "Approved" : workflow.status === "rejected" ? "Needs Changes" : "Pending Review",
          approvalNote: "Extraction completed. Review and continue.",
          extractedData: workflow.extracted_data || {},
          validation: workflow.validation || {},
          insights: workflow.insights || {},
          fieldMapping: workflow.field_mapping || {},
          generatedFilename: workflow.generated_filename,
          generatedPath: workflow.generated_path,
          version: workflow.version,
          processingStatus: workflow.processing_status,
          status: workflow.status,
        });
        processingRef.current.completionId = null;
      }, 400);
    } catch (error) {
      clearProcessingTimers();
      setStage("idle");
      setUploadError(error.message || "Processing timed out. Please try again.");
    }
  };

  const handleSelectedFile = (file) => {
    if (!file) {
      return;
    }

    if (!isSupportedFile(file)) {
      clearProcessingTimers();
      setUploadError("Only PDF or DOCX files are supported.");
      return;
    }

    startProcessing(file);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setDragActive(false);
    handleSelectedFile(event.dataTransfer.files[0]);
  };

  const handleFileChange = (event) => {
    handleSelectedFile(event.target.files?.[0]);
    event.target.value = "";
  };

  const reset = () => {
    clearProcessingTimers();
    setStage("idle");
    setFileName("");
    setTemplate("");
    setSectorKey("");
    setProcStep(0);
    setEditMode(false);
    setPreviewOpen(false);
    setUploadError("");
    setFields({});
    setCurrentDocument(null);
    setProcessingDocId(null);
    setAvailableTemplates([]);
    setFailedThumbnailIds({});
    setAiFixChanges([]);
    setAiFixedFields([]);
    setAiFixing(false);
  };

  useEffect(() => {
    if (!resumeDocument?.backendId) {
      return;
    }

    const initializeResumeState = async () => {
      clearProcessingTimers();
      setUploadError("");
      setFileName(resumeDocument.fileName || "");
      setFields(denormalizeFieldsForEditor(resumeDocument.extractedData || {}));
      setSectorKey(resumeDocument.sectorKey || "");
      setTemplate(resumeDocument.templateId ? String(resumeDocument.templateId) : "");
      setEditMode(true);
      setPreviewOpen(false);
      setCurrentDocument(resumeDocument);
      setProcessingDocId(resumeDocument.backendId);
      setFailedThumbnailIds({});
      setAiFixChanges([]);
      setAiFixedFields([]);
      setAiFixing(false);

      if (resumeDocument.sectorKey) {
        try {
          await loadTemplatesForSector(resumeDocument.sectorKey, resumeDocument.templateId || null);
          setStage("extracted");
        } catch (error) {
          setAvailableTemplates([]);
          setStage("extracted");
          setUploadError(error.message || "Unable to load sector templates.");
        }
      } else {
        setAvailableTemplates([]);
        setStage("extracted");
      }
    };

    initializeResumeState();
    onResumeConsumed?.();
  }, [resumeDocument?.backendId]);

  const handleAiAutoFix = async () => {
    if (!currentDocument || aiFixing) {
      return;
    }

    setAiFixing(true);
    setUploadError("");

    const response = await requestAiAutoFix({
      doc_id: currentDocument.backendId || processingDocId,
      extracted_data: normalizedEditorFields,
      errors: validationIssues,
      document_type: currentDocument.docTypeKey || null,
      sector_key: sectorKey || currentDocument.sectorKey || null,
    });

    setAiFixing(false);

    if (!response.ok) {
      setUploadError(response.error || "Unable to apply AI fixes.");
      return;
    }

    const result = response.result || {};
    const nextFixedData = result.fixed_data || normalizedEditorFields;
    const nextValidation = result.validation || currentDocument.validation || {};
    const nextInsights = result.insights || currentDocument.insights || {};
    const nextFieldMapping = result.field_mapping || currentDocument.fieldMapping || {};
    const changedFields =
      result.applied_fields?.length > 0
        ? result.applied_fields
        : Object.keys(nextFixedData).filter(
            (fieldKey) => String(normalizedEditorFields[fieldKey] || "") !== String(nextFixedData[fieldKey] || ""),
          );

    setFields(denormalizeFieldsForEditor(nextFixedData));
    setAiFixChanges(result.changes || []);
    setAiFixedFields(changedFields);
    setCurrentDocument((existingDocument) =>
      existingDocument
        ? {
            ...existingDocument,
            extractedData: nextFixedData,
            fields: denormalizeFieldsForEditor(nextFixedData),
            validation: nextValidation,
            insights: nextInsights,
            fieldMapping: nextFieldMapping,
            approvalNote:
              result.changes?.length > 0
                ? "AI fixes applied. Review the highlighted fields, then continue to generation."
                : existingDocument.approvalNote,
          }
        : existingDocument,
    );
  };

  const advance = async () => {
    if (stage === "extracted") {
      setStage("sectorsel");
      return;
    }

    if (stage === "sectorsel" && sectorKey) {
      try {
        await loadTemplatesForSector(sectorKey, currentDocument?.templateId || null);
      } catch (error) {
        setUploadError(error.message || "Unable to load templates.");
        return;
      }
      setStage("templatesel");
      return;
    }

    if (stage === "templatesel" && template) {
      const selectedTemplate = templateOptions.find((entry) => String(entry.id) === String(template));
      const result = await generateTrackedDocument({
        docId: processingDocId,
        documentType: selectedTemplate?.documentType || currentDocument?.docTypeKey || "invoice",
        templateId: selectedTemplate?.id,
        sectorKey,
        fields,
      });

      if (!result.ok) {
        const shouldForce = window.confirm(buildValidationPrompt(result.error, result.validation || {}));
        if (!shouldForce) {
          setUploadError(
            result.validation?.errors?.length
              ? `${result.error} ${result.validation.errors.slice(0, 2).join(" ")}`
              : result.error,
          );
          return;
        }
        const forcedResult = await generateTrackedDocument({
          docId: processingDocId,
          documentType: selectedTemplate?.documentType || currentDocument?.docTypeKey || "invoice",
          templateId: selectedTemplate?.id,
          sectorKey,
          fields,
          forceGenerate: true,
        });
        if (!forcedResult.ok) {
          setUploadError(forcedResult.error);
          return;
        }
        const refreshedDocument = forcedResult.snapshot.documents.find(
          (document) => document.backendId === processingDocId,
        );
        setCurrentDocument(refreshedDocument || null);
        onDocumentCreated?.(forcedResult.snapshot);
        setStage("preview");
        return;
      }
      const refreshedDocument = result.snapshot.documents.find((document) => document.backendId === processingDocId);
      setCurrentDocument(refreshedDocument || null);
      onDocumentCreated?.(result.snapshot);
      setStage("preview");
    }
  };

  const stepLabels = [
    "Upload",
    "AI Processing",
    "Review Data",
    "Sector",
    "Template",
    "Preview",
  ];
  const stageMap = {
    idle: 0,
    processing: 1,
    extracted: 2,
    sectorsel: 3,
    templatesel: 4,
    preview: 5,
  };
  const currentStep = stageMap[stage] || 0;

  if (!user) {
    return (
      <div style={{ minHeight: "100vh", padding: "110px 24px 80px", position: "relative" }}>
        <div style={{ maxWidth: 760, margin: "0 auto" }}>
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              borderRadius: 26,
              padding: "38px 34px",
              background: theme.card,
              border: `1px solid ${theme.border}`,
              textAlign: "center",
            }}
          >
            <div
              style={{
                width: 68,
                height: 68,
                margin: "0 auto 18px",
                borderRadius: 20,
                background: theme.accentLo,
                border: `1px solid ${theme.accent}44`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: theme.accent,
              }}
            >
              <Lock size={28} />
            </div>
            <h1 style={{ fontSize: "clamp(28px, 4vw, 42px)", color: theme.text, fontWeight: 800, letterSpacing: "-1.6px" }}>
              Sign in to start tracked outputs
            </h1>
            <p style={{ color: theme.textSec, fontSize: 15, lineHeight: 1.7, margin: "16px auto 0", maxWidth: 520 }}>
              Document tracking, dashboard history, and administrator approval only work when the request is tied to a real local account.
            </p>
            <button
              onClick={() => setPage("auth")}
              style={{
                marginTop: 24,
                padding: "14px 22px",
                borderRadius: 12,
                border: "none",
                background: theme.grad,
                color: "#fff",
                fontSize: 14,
                fontWeight: 700,
              }}
            >
              Open Sign In
            </button>
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", padding: "100px 24px 80px", position: "relative" }}>
      <div style={{ position: "absolute", inset: 0, zIndex: 0, pointerEvents: "none", overflow: "hidden" }}>
        <ParallaxBlob
          x={-5}
          y={5}
          size={400}
          color={mode === "dark" ? "rgba(79,142,247,0.06)" : "rgba(37,99,235,0.05)"}
          speed={0.1}
        />
        <ParallaxBlob
          x={75}
          y={50}
          size={350}
          color={mode === "dark" ? "rgba(155,109,255,0.05)" : "rgba(124,58,237,0.04)"}
          speed={0.15}
        />
      </div>

      <div style={{ maxWidth: 860, margin: "0 auto", position: "relative", zIndex: 1 }}>
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} style={{ textAlign: "center", marginBottom: 40 }}>
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: theme.accent,
              letterSpacing: "0.12em",
              marginBottom: 12,
            }}
          >
            TRACKED DOCUMENT PROCESSOR
          </div>
          <h1
            style={{
              fontFamily: "'Plus Jakarta Sans', sans-serif",
              fontSize: "clamp(28px, 4vw, 48px)",
              fontWeight: 800,
              letterSpacing: "-2px",
              color: theme.text,
              marginBottom: 12,
            }}
          >
            Upload and{" "}
            <span
              style={{
                background: theme.gradText,
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              Track
            </span>
          </h1>
          <p style={{ fontSize: 15, color: theme.textSec, maxWidth: 560, margin: "0 auto" }}>
            Every generated output is stored locally, receives a sector-aware tracking ID, and stays visible in the dashboard until an administrator reviews it.
          </p>
          {uploadError && (
            <div style={{ marginTop: 14, color: theme.danger, fontSize: 13, fontWeight: 600 }}>{uploadError}</div>
          )}
        </motion.div>

        {stage !== "idle" && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            style={{ display: "flex", alignItems: "center", marginBottom: 32, overflowX: "auto", paddingBottom: 4 }}
          >
            {stepLabels.map((label, index) => (
              <div key={label} style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: "50%",
                      background:
                        index < currentStep ? theme.success : index === currentStep ? theme.accent : theme.border,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 11,
                      fontWeight: 700,
                      color: index <= currentStep ? "#fff" : theme.textMut,
                    }}
                  >
                    {index < currentStep ? <Check size={13} /> : index + 1}
                  </div>
                  <span style={{ fontSize: 10, fontWeight: 600, color: index <= currentStep ? theme.text : theme.textMut }}>
                    {label}
                  </span>
                </div>
                {index < stepLabels.length - 1 && (
                  <div
                    style={{
                      flex: "0 0 34px",
                      height: 2,
                      margin: "0 6px",
                      background: index < currentStep ? theme.success : theme.border,
                      borderRadius: 2,
                      marginBottom: 16,
                    }}
                  />
                )}
              </div>
            ))}
          </motion.div>
        )}

        <AnimatePresence mode="wait">
          {stage === "idle" && (
            <motion.div
              key="idle"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.4 }}
            >
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => inputRef.current?.click()}
                style={{
                  borderRadius: 22,
                  padding: "64px 40px",
                  border: `2px dashed ${dragActive ? theme.accent : theme.border}`,
                  background:
                    dragActive
                      ? theme.accentLo
                      : mode === "dark"
                        ? "rgba(11,18,32,0.6)"
                        : "rgba(255,255,255,0.7)",
                  textAlign: "center",
                  cursor: "pointer",
                  backdropFilter: "blur(12px)",
                  boxShadow: dragActive ? `0 0 0 4px ${theme.accentGlow}` : "none",
                }}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept=".pdf,.docx"
                  style={{ display: "none" }}
                  onChange={handleFileChange}
                />
                <motion.div animate={dragActive ? { scale: 1.16, y: -6 } : { scale: 1, y: 0 }} style={{ display: "inline-flex", marginBottom: 22 }}>
                  <div
                    style={{
                      width: 76,
                      height: 76,
                      borderRadius: 20,
                      background: dragActive ? theme.accentLo : mode === "dark" ? theme.card : "#f0f4fb",
                      border: `1px solid ${dragActive ? `${theme.accent}66` : theme.border}`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: dragActive ? theme.accent : theme.textMut,
                    }}
                  >
                    <Upload size={30} />
                  </div>
                </motion.div>
                <h3 style={{ fontSize: 20, fontWeight: 700, color: theme.text, marginBottom: 9 }}>
                  {dragActive ? "Release to upload" : "Drop your document here"}
                </h3>
                <p style={{ color: theme.textSec, fontSize: 14, marginBottom: 26 }}>PDF or DOCX only · tracked output enabled</p>
                <div
                  style={{
                    display: "inline-block",
                    padding: "11px 28px",
                    borderRadius: 10,
                    background: theme.grad,
                    color: "#fff",
                    fontSize: 14,
                    fontWeight: 700,
                    boxShadow: `0 6px 24px ${theme.accentGlow}`,
                  }}
                >
                  Browse Files
                </div>
                <div style={{ display: "flex", justifyContent: "center", gap: 24, marginTop: 30, flexWrap: "wrap" }}>
                  {["Tracked IDs", "Role-based review", "Approval status sync"].map((tag) => (
                    <div key={tag} style={{ display: "flex", alignItems: "center", gap: 6, color: theme.textMut, fontSize: 12 }}>
                      <Lock size={11} color={theme.teal} /> {tag}
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {stage === "processing" && (
            <motion.div key="proc" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
              <div
                style={{
                  borderRadius: 22,
                  padding: "48px 40px",
                  background: mode === "dark" ? theme.card : theme.surface,
                  border: `1px solid ${theme.border}`,
                }}
              >
                <div style={{ textAlign: "center", marginBottom: 36 }}>
                  <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 5, marginBottom: 24, height: 48 }}>
                    {[0.4, 0.7, 1, 0.85, 0.6, 0.9, 0.5, 0.75].map((heightFactor, index) => (
                      <motion.div
                        key={index}
                        animate={{ height: [`${heightFactor * 100}%`, "22%", `${heightFactor * 100}%`] }}
                        transition={{ repeat: Infinity, duration: 1.1, delay: index * 0.08, ease: "easeInOut" }}
                        style={{ width: 5, background: theme.grad, borderRadius: 4 }}
                      />
                    ))}
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: theme.text, marginBottom: 6 }}>
                    AI is processing your document...
                  </div>
                  <div style={{ fontSize: 13, color: theme.textMut }}>{fileName}</div>
                </div>

                <div style={{ maxWidth: 440, margin: "0 auto", display: "grid", gap: 10 }}>
                  {procSteps.map((step, index) => {
                    const done = index < procStep;
                    const active = index === procStep - 1 && procStep <= procSteps.length;

                    return (
                      <div
                        key={step.label}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                          padding: "12px 16px",
                          borderRadius: 11,
                          background: done
                            ? `${theme.success}0c`
                            : active
                              ? `${step.color}0d`
                              : mode === "dark"
                                ? "#ffffff06"
                                : "#00000004",
                          border: `1px solid ${done ? `${theme.success}33` : active ? `${step.color}44` : theme.border}`,
                        }}
                      >
                        <div style={{ color: done ? theme.success : active ? step.color : theme.textMut, flexShrink: 0 }}>
                          {done ? (
                            <CheckCircle size={16} />
                          ) : active ? (
                            <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}>
                              <Loader size={16} />
                            </motion.div>
                          ) : (
                            step.icon
                          )}
                        </div>
                        <span style={{ fontSize: 13, fontWeight: 500, color: done ? theme.success : active ? theme.text : theme.textMut }}>
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {stage === "extracted" && (
            <motion.div key="extracted" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div
                style={{
                  padding: "18px 20px",
                  borderRadius: 16,
                  marginBottom: 20,
                  background: theme.gradSoft,
                  border: `1px solid ${theme.border}`,
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <CheckCircle size={20} color={theme.success} />
                <div>
                  <div style={{ color: theme.text, fontWeight: 700, fontSize: 14 }}>
                    Extraction complete - {Object.keys(fields).length} fields prepared for review
                  </div>
                  <div style={{ color: theme.textSec, fontSize: 12, marginTop: 2 }}>
                    {fileName} · Validate, fix, and continue to sector and template selection
                  </div>
                </div>
                <div
                  style={{
                    marginLeft: "auto",
                    padding: "6px 10px",
                    borderRadius: 999,
                    background: validationIssues.length > 0 ? theme.dangerLo : theme.successLo,
                    color: validationIssues.length > 0 ? theme.danger : theme.success,
                    fontSize: 11,
                    fontWeight: 800,
                    letterSpacing: "0.04em",
                  }}
                >
                  {validationIssues.length > 0 ? `${validationIssues.length} issues flagged` : "Ready for next step"}
                </div>
                <button
                  onClick={() => setEditMode((currentValue) => !currentValue)}
                  style={{
                    padding: "7px 14px",
                    borderRadius: 8,
                    background: editMode ? theme.accentLo : "transparent",
                    border: `1px solid ${editMode ? theme.accent : theme.border}`,
                    color: editMode ? theme.accent : theme.textSec,
                    fontSize: 12,
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Edit3 size={13} /> {editMode ? "Done" : "Edit"}
                </button>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
                  gap: 20,
                  alignItems: "start",
                }}
              >
                <div style={{ display: "grid", gap: 20 }}>
                  <div
                    style={{
                      borderRadius: 20,
                      overflow: "hidden",
                      background: mode === "dark" ? theme.card : theme.surface,
                      border: `1px solid ${theme.border}`,
                    }}
                  >
                    <div
                      style={{
                        padding: "16px 20px",
                        borderBottom: `1px solid ${theme.border}`,
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        background: mode === "dark" ? "#ffffff03" : "#f9fbff",
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <AlertCircle size={15} color={validationIssues.length > 0 ? theme.danger : theme.success} />
                          <span style={{ fontWeight: 700, color: theme.text, fontSize: 14 }}>Validation Review</span>
                        </div>
                        <div style={{ color: theme.textSec, fontSize: 12, marginTop: 4 }}>
                          AI detected issues from extracted data and document context.
                        </div>
                      </div>
                      <motion.button
                        onClick={handleAiAutoFix}
                        disabled={validationIssues.length === 0 || aiFixing}
                        whileHover={validationIssues.length > 0 && !aiFixing ? { scale: 1.02 } : {}}
                        whileTap={validationIssues.length > 0 && !aiFixing ? { scale: 0.98 } : {}}
                        style={{
                          padding: "10px 14px",
                          borderRadius: 10,
                          border: "none",
                          background: validationIssues.length === 0 || aiFixing ? theme.border : theme.grad,
                          color: validationIssues.length === 0 || aiFixing ? theme.textMut : "#fff",
                          fontSize: 13,
                          fontWeight: 700,
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          cursor: validationIssues.length === 0 || aiFixing ? "not-allowed" : "pointer",
                        }}
                      >
                        {aiFixing ? (
                          <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}>
                            <Loader size={15} />
                          </motion.div>
                        ) : (
                          <Sparkles size={15} />
                        )}
                        {aiFixing ? "Fixing..." : "Fix with AI"}
                      </motion.button>
                    </div>

                    <div style={{ padding: "18px 20px", display: "grid", gap: 14 }}>
                      {currentDocument?.validation?.errors?.length > 0 && (
                        <div
                          style={{
                            padding: "14px 16px",
                            borderRadius: 14,
                            background: theme.dangerLo,
                            border: `1px solid ${theme.danger}33`,
                            display: "grid",
                            gap: 8,
                          }}
                        >
                          <div style={{ fontSize: 11, fontWeight: 800, color: theme.danger, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                            Errors
                          </div>
                          {currentDocument.validation.errors.map((error) => (
                            <div key={error} style={{ color: theme.textSec, fontSize: 13, lineHeight: 1.6 }}>
                              {error}
                            </div>
                          ))}
                        </div>
                      )}

                      {currentDocument?.validation?.warnings?.length > 0 && (
                        <div
                          style={{
                            padding: "14px 16px",
                            borderRadius: 14,
                            background: `${theme.warning}14`,
                            border: `1px solid ${theme.warning}33`,
                            display: "grid",
                            gap: 8,
                          }}
                        >
                          <div style={{ fontSize: 11, fontWeight: 800, color: theme.warning, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                            Warnings
                          </div>
                          {currentDocument.validation.warnings.map((warning) => (
                            <div key={warning} style={{ color: theme.textSec, fontSize: 13, lineHeight: 1.6 }}>
                              {warning}
                            </div>
                          ))}
                        </div>
                      )}

                      {validationIssues.length === 0 && (
                        <div
                          style={{
                            padding: "14px 16px",
                            borderRadius: 14,
                            background: theme.successLo,
                            border: `1px solid ${theme.success}33`,
                            color: theme.textSec,
                            fontSize: 13,
                            lineHeight: 1.6,
                          }}
                        >
                          No blocking issues were detected. You can continue or ask the assistant for a quick document summary.
                        </div>
                      )}

                      {aiFixChanges.length > 0 && (
                        <div
                          style={{
                            padding: "14px 16px",
                            borderRadius: 14,
                            background: theme.successLo,
                            border: `1px solid ${theme.success}33`,
                            display: "grid",
                            gap: 8,
                          }}
                        >
                          <div style={{ fontSize: 11, fontWeight: 800, color: theme.success, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                            AI Fixes Applied
                          </div>
                          {aiFixChanges.map((change) => (
                            <div key={change} style={{ color: theme.textSec, fontSize: 13, lineHeight: 1.6 }}>
                              {change}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      borderRadius: 20,
                      overflow: "hidden",
                      background: mode === "dark" ? theme.card : theme.surface,
                      border: `1px solid ${theme.border}`,
                    }}
                  >
                    <div
                      style={{
                        padding: "14px 22px",
                        borderBottom: `1px solid ${theme.border}`,
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        background: mode === "dark" ? "#ffffff03" : "#f9fbff",
                      }}
                    >
                      <FileText size={15} color={theme.accent} />
                      <span style={{ fontWeight: 700, color: theme.text, fontSize: 14 }}>Extracted Document Fields</span>
                    </div>
                    <div style={{ padding: "20px 22px" }}>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
                        {Object.entries(fields).map(([key, value]) => {
                          const fieldKey =
                            Object.keys(normalizeEditorFields({ [key]: value }))[0] ||
                            String(key).trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
                          const isMissing = missingFieldKeys.has(fieldKey);
                          const isFixed = fixedFieldKeys.has(fieldKey);
                          const fieldBorder = isFixed
                            ? `${theme.success}55`
                            : isMissing
                              ? `${theme.danger}55`
                              : editMode
                                ? `${theme.accent}44`
                                : theme.border;
                          const fieldBackground = isFixed
                            ? theme.successLo
                            : isMissing
                              ? theme.dangerLo
                              : mode === "dark"
                                ? "#ffffff04"
                                : "#f4f7fd";

                          return (
                            <motion.div
                              key={key}
                              animate={isFixed ? { scale: [1, 1.01, 1] } : { scale: 1 }}
                              transition={{ duration: 0.35 }}
                              style={{
                                padding: "12px 14px",
                                borderRadius: 14,
                                background: fieldBackground,
                                border: `1px solid ${fieldBorder}`,
                                boxShadow: isFixed ? `0 0 0 1px ${theme.success}22` : "none",
                              }}
                            >
                              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
                                <div style={{ fontSize: 10, color: theme.textMut, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                                  {key}
                                </div>
                                {isFixed && (
                                  <span
                                    style={{
                                      padding: "3px 7px",
                                      borderRadius: 999,
                                      background: `${theme.success}18`,
                                      color: theme.success,
                                      fontSize: 10,
                                      fontWeight: 800,
                                    }}
                                  >
                                    AI fixed
                                  </span>
                                )}
                                {!isFixed && isMissing && (
                                  <span
                                    style={{
                                      padding: "3px 7px",
                                      borderRadius: 999,
                                      background: `${theme.danger}18`,
                                      color: theme.danger,
                                      fontSize: 10,
                                      fontWeight: 800,
                                    }}
                                  >
                                    Missing
                                  </span>
                                )}
                              </div>
                              {editMode ? (
                                <input
                                  value={value}
                                  onChange={(event) =>
                                    setFields((currentFields) => ({ ...currentFields, [key]: event.target.value }))
                                  }
                                  style={{
                                    width: "100%",
                                    background: "none",
                                    border: "none",
                                    color: theme.text,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    outline: "none",
                                  }}
                                />
                              ) : (
                                <div style={{ fontSize: 13, fontWeight: 600, color: theme.text }}>{value || "N/A"}</div>
                              )}
                            </motion.div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {!!collectInsightItems(currentDocument?.insights).length && (
                    <div
                      style={{
                        padding: "16px 18px",
                        borderRadius: 16,
                        background: `${theme.violet}12`,
                        border: `1px solid ${theme.violet}33`,
                        display: "grid",
                        gap: 8,
                      }}
                    >
                      <div style={{ fontSize: 11, fontWeight: 800, color: theme.violet, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                        AI Suggestions
                      </div>
                      {collectInsightItems(currentDocument?.insights).slice(0, 4).map((item) => (
                        <div key={item} style={{ color: theme.textSec, fontSize: 13, lineHeight: 1.6 }}>
                          {item}
                        </div>
                      ))}
                    </div>
                  )}

                  <div style={{ display: "flex", gap: 12 }}>
                    <motion.button
                      onClick={advance}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      style={{
                        flex: 1,
                        padding: "13px",
                        borderRadius: 11,
                        background: theme.grad,
                        border: "none",
                        color: "#fff",
                        fontSize: 14,
                        fontWeight: 700,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 8,
                      }}
                    >
                      Select Sector <ChevronRight size={16} />
                    </motion.button>
                    <button
                      onClick={reset}
                      style={{
                        padding: "13px 20px",
                        borderRadius: 11,
                        background: "transparent",
                        border: `1px solid ${theme.border}`,
                        color: theme.textSec,
                        fontSize: 13,
                        fontWeight: 500,
                      }}
                    >
                      Reset
                    </button>
                  </div>
                </div>

                <AiChatPanel
                  theme={theme}
                  docId={currentDocument?.backendId || processingDocId}
                  documentType={currentDocument?.docTypeKey || null}
                  sectorKey={sectorKey || currentDocument?.sectorKey || null}
                  extractedData={currentDocument?.extractedData || normalizedEditorFields}
                  validationIssues={validationIssues}
                  onFixWithAi={handleAiAutoFix}
                  isFixing={aiFixing}
                  fixApplied={aiFixChanges.length > 0}
                  fixChanges={aiFixChanges}
                />
              </div>
            </motion.div>
          )}

          {stage === "sectorsel" && (
            <motion.div key="sectorsel" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div
                style={{
                  borderRadius: 22,
                  padding: "36px 32px",
                  background: mode === "dark" ? theme.card : theme.surface,
                  border: `1px solid ${theme.border}`,
                  marginBottom: 20,
                }}
              >
                <h3 style={{ fontSize: 18, fontWeight: 700, color: theme.text, marginBottom: 6 }}>Choose the sector</h3>
                <p style={{ color: theme.textSec, fontSize: 13, marginBottom: 28 }}>
                  This sector decides the tracking prefix your output will receive, for example TECH-0001 or LEGAL-0001.
                </p>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
                  {SECTORS.map((sector) => (
                    <SectorCard
                      key={sector.key}
                      sector={sector}
                      selected={sectorKey === sector.key}
                      mode={mode}
                      theme={theme}
                      onClick={() => setSectorKey(sector.key)}
                    />
                  ))}
                </div>
              </div>

              <div style={{ display: "flex", gap: 12 }}>
                <motion.button
                  onClick={advance}
                  disabled={!sectorKey}
                  whileHover={sectorKey ? { scale: 1.03 } : {}}
                  style={{
                    flex: 1,
                    padding: "13px",
                    borderRadius: 11,
                    background: sectorKey ? theme.grad : theme.border,
                    border: "none",
                    color: sectorKey ? "#fff" : theme.textMut,
                    fontSize: 14,
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    cursor: sectorKey ? "pointer" : "not-allowed",
                  }}
                >
                  View Sector Templates <ChevronRight size={16} />
                </motion.button>
                <button
                  onClick={() => setStage("extracted")}
                  style={{
                    padding: "13px 20px",
                    borderRadius: 11,
                    background: "transparent",
                    border: `1px solid ${theme.border}`,
                    color: theme.textSec,
                    fontSize: 13,
                  }}
                >
                  Back
                </button>
              </div>
            </motion.div>
          )}

          {stage === "templatesel" && (
            <motion.div key="templatesel" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div
                style={{
                  borderRadius: 22,
                  padding: "36px 32px",
                  background: mode === "dark" ? theme.card : theme.surface,
                  border: `1px solid ${theme.border}`,
                  marginBottom: 20,
                }}
              >
                <h3 style={{ fontSize: 18, fontWeight: 700, color: theme.text, marginBottom: 6 }}>Select a template</h3>
                <p style={{ color: theme.textSec, fontSize: 13, marginBottom: 28 }}>
                  Sector-specific templates appear here directly after sector selection. Choose one and DocuMint will use its mapped document type automatically.
                </p>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 16 }}>
                  {templateOptions.map((templateOption, index) => {
                    const templateId = String(templateOption.id);
                    const previewColors = [theme.accent, theme.violet, theme.teal];

                    return (
                      <motion.button
                        key={templateId}
                        whileHover={{ scale: 1.03, y: -3 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => setTemplate(templateId)}
                        style={{
                          padding: 0,
                          borderRadius: 16,
                          overflow: "hidden",
                          border: `2px solid ${template === templateId ? previewColors[index % 3] : theme.border}`,
                          background: "none",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        <div
                          style={{
                            height: 120,
                            background: theme.bgAlt,
                            position: "relative",
                            borderBottom: `1px solid ${theme.border}`,
                            overflow: "hidden",
                          }}
                        >
                          {templateOption.thumbnailUrl && !failedThumbnailIds[templateId] ? (
                            <img
                              src={templateOption.thumbnailUrl}
                              alt={templateOption.name}
                              onError={() =>
                                setFailedThumbnailIds((current) => ({ ...current, [templateId]: true }))
                              }
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            />
                          ) : (
                            <div style={{ padding: 14 }}>
                              <div style={{ width: "60%", height: 6, borderRadius: 3, background: previewColors[index % 3], marginBottom: 8, opacity: 0.8 }} />
                              <div style={{ width: "90%", height: 3, borderRadius: 2, background: theme.border, marginBottom: 5 }} />
                              <div style={{ width: "75%", height: 3, borderRadius: 2, background: theme.border, marginBottom: 5 }} />
                              <div style={{ width: "85%", height: 3, borderRadius: 2, background: theme.border, marginBottom: 12 }} />
                              <div style={{ display: "flex", gap: 6 }}>
                                {[40, 55, 45].map((width, chipIndex) => (
                                  <div
                                    key={chipIndex}
                                    style={{
                                      flex: `0 0 ${width}px`,
                                      height: 18,
                                      borderRadius: 4,
                                      background: chipIndex === 0 ? `${previewColors[index % 3]}33` : theme.border,
                                    }}
                                  />
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                        <div style={{ padding: "12px 14px", background: mode === "dark" ? theme.card : theme.surface }}>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                            <div style={{ fontSize: 13, fontWeight: 700, color: theme.text }}>{templateOption.name}</div>
                            {templateOption.source === "admin" && (
                              <span
                                style={{
                                  padding: "3px 8px",
                                  borderRadius: 999,
                                  background: `${theme.success}16`,
                                  border: `1px solid ${theme.success}33`,
                                  color: theme.success,
                                  fontSize: 10,
                                  fontWeight: 800,
                                  letterSpacing: "0.04em",
                                }}
                              >
                                ADMIN
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 11, color: theme.textMut, marginTop: 2 }}>
                            {templateOption.description}
                          </div>
                          <div style={{ fontSize: 11, color: previewColors[index % 3], fontWeight: 700, marginTop: 6 }}>
                            {templateOption.documentTypeLabel}
                          </div>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: "flex", gap: 12 }}>
                <motion.button
                  onClick={advance}
                  disabled={!template}
                  whileHover={template ? { scale: 1.03 } : {}}
                  style={{
                    flex: 1,
                    padding: "13px",
                    borderRadius: 11,
                    background: template ? theme.grad : theme.border,
                    border: "none",
                    color: template ? "#fff" : theme.textMut,
                    fontSize: 14,
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    cursor: template ? "pointer" : "not-allowed",
                  }}
                >
                  Generate Tracked Output <Sparkles size={15} />
                </motion.button>
                <button
                  onClick={() => setStage("sectorsel")}
                  style={{
                    padding: "13px 20px",
                    borderRadius: 11,
                    background: "transparent",
                    border: `1px solid ${theme.border}`,
                    color: theme.textSec,
                    fontSize: 13,
                  }}
                >
                  Back
                </button>
              </div>
            </motion.div>
          )}

          {stage === "preview" && currentDocument && (
            <motion.div key="preview" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div style={{ display: "flex", gap: 10, marginBottom: 20, flexWrap: "wrap" }}>
                {[
                  { label: currentDocument.id, color: theme.accent },
                  { label: currentDocument.sectorLabel, color: theme.violet },
                  { label: currentDocument.statusLabel, color: currentDocument.status === "approved" ? theme.success : theme.warning },
                ].map(({ label, color }) => (
                  <span
                    key={label}
                    style={{
                      padding: "5px 12px",
                      borderRadius: 100,
                      fontSize: 12,
                      fontWeight: 700,
                      background: `${color}18`,
                      border: `1px solid ${color}44`,
                      color,
                    }}
                  >
                    {label}
                  </span>
                ))}
              </div>

              <div
                style={{
                  borderRadius: 20,
                  overflow: "hidden",
                  background: mode === "dark" ? theme.card : theme.surface,
                  border: `1px solid ${theme.border}`,
                  marginBottom: 20,
                }}
              >
                <div
                  style={{
                    padding: "14px 22px",
                    borderBottom: `1px solid ${theme.border}`,
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    background: mode === "dark" ? "#ffffff03" : "#f6f9ff",
                  }}
                >
                  <div style={{ display: "flex", gap: 6 }}>
                    {[theme.danger, theme.warning, theme.success].map((color, index) => (
                      <div key={index} style={{ width: 11, height: 11, borderRadius: "50%", background: color, opacity: 0.7 }} />
                    ))}
                  </div>
                  <span style={{ flex: 1, textAlign: "center", fontSize: 12, color: theme.textMut, fontWeight: 600 }}>
                    {currentDocument.docType} - {currentDocument.template}
                  </span>
                  <button
                    onClick={() => setEditMode((currentValue) => !currentValue)}
                    style={{
                      padding: "5px 12px",
                      borderRadius: 7,
                      border: `1px solid ${theme.border}`,
                      background: editMode ? theme.accentLo : "transparent",
                      color: editMode ? theme.accent : theme.textSec,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    <Edit3 size={11} /> {editMode ? "Done Editing" : "Edit"}
                  </button>
                </div>

                <div style={{ padding: "18px 22px", borderBottom: `1px solid ${theme.border}`, background: mode === "dark" ? "#ffffff02" : "#fbfcff" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14 }}>
                    <div>
                      <div style={{ fontSize: 10, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>TRACKING ID</div>
                      <div style={{ color: theme.text, fontSize: 15, fontWeight: 800, marginTop: 6 }}>{currentDocument.id}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>STATUS</div>
                      <div style={{ color: theme.text, fontSize: 15, fontWeight: 700, marginTop: 6 }}>{currentDocument.statusLabel}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>OWNER</div>
                      <div style={{ color: theme.text, fontSize: 15, fontWeight: 700, marginTop: 6 }}>{user.name}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: theme.textMut, fontWeight: 700, letterSpacing: "0.08em" }}>APPROVAL NOTE</div>
                      <div style={{ color: theme.textSec, fontSize: 13, marginTop: 6 }}>{currentDocument.approvalNote}</div>
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    padding: "32px 36px",
                    maxHeight: previewOpen ? "none" : 480,
                    overflowY: previewOpen ? "visible" : "auto",
                  }}
                >
                  <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", maxWidth: 640, margin: "0 auto" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 28, paddingBottom: 20, borderBottom: `2px solid ${theme.accent}` }}>
                      <div>
                        <div style={{ fontSize: 24, fontWeight: 900, letterSpacing: "-0.5px", color: theme.text, textTransform: "uppercase" }}>
                          {currentDocument.docType}
                        </div>
                        <div style={{ color: theme.accent, fontSize: 13, fontWeight: 600, marginTop: 3 }}>{currentDocument.id}</div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontWeight: 800, fontSize: 15, color: theme.text }}>{currentDocument.template}</div>
                        <div style={{ fontSize: 12, color: theme.textMut, marginTop: 2 }}>{currentDocument.sectorLabel} workflow</div>
                      </div>
                    </div>

                    {currentDocument.validation?.errors?.length > 0 && (
                      <div style={{ padding: "14px 16px", borderRadius: 10, background: theme.dangerLo, border: `1px solid ${theme.danger}22`, marginBottom: 18 }}>
                        <div style={{ fontSize: 11, color: theme.danger, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>Validation Errors</div>
                        <div style={{ display: "grid", gap: 6 }}>
                          {currentDocument.validation.errors.map((error) => (
                            <div key={error} style={{ fontSize: 13, color: theme.textSec }}>
                              {error}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {currentDocument.validation?.warnings?.length > 0 && (
                      <div style={{ padding: "14px 16px", borderRadius: 10, background: `${theme.warning}14`, border: `1px solid ${theme.warning}22`, marginBottom: 18 }}>
                        <div style={{ fontSize: 11, color: theme.warning, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>Warnings</div>
                        <div style={{ display: "grid", gap: 6 }}>
                          {currentDocument.validation.warnings.map((warning) => (
                            <div key={warning} style={{ fontSize: 13, color: theme.textSec }}>
                              {warning}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {!!collectInsightItems(currentDocument.insights).length && (
                      <div style={{ padding: "14px 16px", borderRadius: 10, background: `${theme.violet}12`, border: `1px solid ${theme.violet}22`, marginBottom: 18 }}>
                        <div style={{ fontSize: 11, color: theme.violet, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>AI Suggestions</div>
                        <div style={{ display: "grid", gap: 6 }}>
                          {collectInsightItems(currentDocument.insights).map((suggestion) => (
                            <div key={suggestion} style={{ fontSize: 13, color: theme.textSec }}>
                              {suggestion}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div style={{ borderRadius: 10, overflow: "hidden", border: `1px solid ${theme.border}`, marginBottom: 20 }}>
                      <div style={{ background: theme.accentLo, padding: "10px 16px", display: "grid", gridTemplateColumns: "1fr auto", gap: 16 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: theme.accent, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                          Extracted Field
                        </span>
                        <span style={{ fontSize: 11, fontWeight: 700, color: theme.accent, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                          Value
                        </span>
                      </div>
                      {Object.entries(fields).map(([label, value], index) => (
                        <div key={`${label}-${index}`} style={{ padding: "10px 16px", display: "grid", gridTemplateColumns: "1fr auto", borderTop: `1px solid ${theme.border}`, gap: 16 }}>
                          <span style={{ fontSize: 13, color: theme.textSec }}>{label}</span>
                          <span style={{ fontSize: 13, color: theme.text, fontWeight: 600, textAlign: "right" }}>{value || "N/A"}</span>
                        </div>
                      ))}
                    </div>

                    <div style={{ padding: "14px 16px", borderRadius: 10, background: theme.accentLo, border: `1px solid ${theme.accent}22` }}>
                      <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>Workflow Summary</div>
                      <div style={{ fontSize: 13, color: theme.textSec }}>
                        Version {currentDocument.version} · {currentDocument.processingStatus} processing · {currentDocument.approvalNote}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <motion.button
                  whileHover={{ scale: 1.03, y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() =>
                    downloadGeneratedDocument(
                      currentDocument.backendId,
                      currentDocument.generatedFilename || `${currentDocument.id}.docx`,
                    )
                  }
                  style={{
                    flex: 1,
                    minWidth: 160,
                    padding: "13px",
                    borderRadius: 11,
                    background: theme.grad,
                    border: "none",
                    color: "#fff",
                    fontSize: 14,
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                  }}
                >
                  <Download size={16} /> Download DOCX
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  onClick={() => setPreviewOpen((currentValue) => !currentValue)}
                  style={{
                    padding: "13px 20px",
                    borderRadius: 11,
                    background: "transparent",
                    border: `1px solid ${theme.border}`,
                    color: theme.text,
                    fontSize: 13,
                    fontWeight: 500,
                    display: "flex",
                    alignItems: "center",
                    gap: 7,
                  }}
                >
                  <Eye size={14} /> {previewOpen ? "Collapse Preview" : "Full Preview"}
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  onClick={() => setPage("profile")}
                  style={{
                    padding: "13px 20px",
                    borderRadius: 11,
                    background: "transparent",
                    border: `1px solid ${theme.border}`,
                    color: theme.textSec,
                    fontSize: 13,
                    display: "flex",
                    alignItems: "center",
                    gap: 7,
                  }}
                >
                  <FileCheck size={14} /> Open Dashboard
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  onClick={reset}
                  style={{
                    padding: "13px 20px",
                    borderRadius: 11,
                    background: "transparent",
                    border: `1px solid ${theme.border}`,
                    color: theme.textSec,
                    fontSize: 13,
                    display: "flex",
                    alignItems: "center",
                    gap: 7,
                  }}
                >
                  <Upload size={14} /> New Upload
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
