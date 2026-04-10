import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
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
import ParallaxBlob from "../components/ParallaxBlob";
import { DOC_TYPES, MOCK_DATA, TEMPLATES } from "../data/uploadData";
import { SECTORS } from "../data/sectors";
import { createDocumentRequest } from "../lib/localDb";
import { getTheme } from "../theme";

const SUPPORTED_EXTENSIONS = [".pdf", ".docx"];

function isSupportedFile(file) {
  const fileName = file?.name?.toLowerCase() ?? "";
  return SUPPORTED_EXTENSIONS.some((extension) => fileName.endsWith(extension));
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

export default function UploadPage({ mode, user, sectorTemplates = [], setPage, onDocumentCreated }) {
  const theme = getTheme(mode);
  const [stage, setStage] = useState("idle");
  const [dragActive, setDragActive] = useState(false);
  const [fileName, setFileName] = useState("");
  const [procStep, setProcStep] = useState(0);
  const [fields, setFields] = useState({ ...MOCK_DATA });
  const [sectorKey, setSectorKey] = useState("");
  const [docType, setDocType] = useState("");
  const [template, setTemplate] = useState("");
  const [editMode, setEditMode] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [currentDocument, setCurrentDocument] = useState(null);
  const inputRef = useRef(null);
  const processingRef = useRef({ intervalId: null, completionId: null });

  const templateOptions = useMemo(() => {
    const baseTemplates = (TEMPLATES[docType] || ["Modern", "Formal", "Minimal"]).map((name) => ({
      name,
      source: "base",
      description:
        name === (TEMPLATES[docType] || [])[0]
          ? "Built-in default template"
          : "Standard document layout",
    }));

    const adminTemplates = sectorTemplates
      .filter((entry) => entry.sectorKey === sectorKey)
      .map((entry) => ({
        name: entry.name,
        source: "admin",
        description: `Admin-added ${entry.sectorLabel} template`,
      }));

    const deduped = [];
    const seen = new Set();

    [...baseTemplates, ...adminTemplates].forEach((entry) => {
      const key = entry.name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(entry);
      }
    });

    return deduped;
  }, [docType, sectorKey, sectorTemplates]);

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

  const startProcessing = (file) => {
    clearProcessingTimers();
    setUploadError("");
    setFileName(file.name);
    setFields({ ...MOCK_DATA });
    setSectorKey("");
    setDocType("");
    setTemplate("");
    setEditMode(false);
    setPreviewOpen(false);
    setCurrentDocument(null);
    setStage("processing");
    setProcStep(0);

    let stepIndex = 0;
    processingRef.current.intervalId = window.setInterval(() => {
      stepIndex += 1;
      setProcStep(stepIndex);

      if (stepIndex >= procSteps.length) {
        clearProcessingTimers();
        processingRef.current.completionId = window.setTimeout(() => {
          setStage("extracted");
          setFields({ ...MOCK_DATA });
          processingRef.current.completionId = null;
        }, 500);
      }
    }, 950);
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
    setDocType("");
    setTemplate("");
    setSectorKey("");
    setProcStep(0);
    setEditMode(false);
    setPreviewOpen(false);
    setUploadError("");
    setFields({ ...MOCK_DATA });
    setCurrentDocument(null);
  };

  const advance = () => {
    if (stage === "extracted") {
      setStage("sectorsel");
      return;
    }

    if (stage === "sectorsel" && sectorKey) {
      setStage("typesel");
      return;
    }

    if (stage === "typesel" && docType) {
      setStage("templatesel");
      return;
    }

    if (stage === "templatesel" && template) {
      const result = createDocumentRequest({
        user,
        sectorKey,
        docType,
        template,
        fileName,
        fields,
      });

      if (!result.ok) {
        setUploadError(result.error);
        setPage("auth");
        return;
      }

      setCurrentDocument(result.document);
      onDocumentCreated?.(result.snapshot);
      setStage("preview");
    }
  };

  const stepLabels = [
    "Upload",
    "AI Processing",
    "Review Data",
    "Sector",
    "Document Type",
    "Template",
    "Preview",
  ];
  const stageMap = {
    idle: 0,
    processing: 1,
    extracted: 2,
    sectorsel: 3,
    typesel: 4,
    templatesel: 5,
    preview: 6,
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
                  padding: "16px 20px",
                  borderRadius: 12,
                  marginBottom: 20,
                  background: theme.successLo,
                  border: `1px solid ${theme.success}44`,
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <CheckCircle size={20} color={theme.success} />
                <div>
                  <div style={{ color: theme.text, fontWeight: 700, fontSize: 14 }}>
                    Extraction complete - {Object.keys(fields).length} fields prepared
                  </div>
                  <div style={{ color: theme.textSec, fontSize: 12, marginTop: 2 }}>
                    {fileName} · Review the extracted data before assigning sector and template
                  </div>
                </div>
                <button
                  onClick={() => setEditMode((currentValue) => !currentValue)}
                  style={{
                    marginLeft: "auto",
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
                    background: mode === "dark" ? "#ffffff03" : "#f9fbff",
                  }}
                >
                  <FileText size={15} color={theme.accent} />
                  <span style={{ fontWeight: 700, color: theme.text, fontSize: 14 }}>Extracted Document Fields</span>
                </div>
                <div style={{ padding: "20px 22px" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 12 }}>
                    {Object.entries(fields).map(([key, value]) => (
                      <div
                        key={key}
                        style={{
                          padding: "12px 14px",
                          borderRadius: 11,
                          background: mode === "dark" ? "#ffffff04" : "#f4f7fd",
                          border: `1px solid ${editMode ? `${theme.accent}44` : theme.border}`,
                        }}
                      >
                        <div style={{ fontSize: 10, color: theme.textMut, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 5 }}>
                          {key}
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
                          <div style={{ fontSize: 13, fontWeight: 600, color: theme.text }}>{value}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: 12 }}>
                <motion.button
                  onClick={advance}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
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
                  Select Document Type <ChevronRight size={16} />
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

          {stage === "typesel" && (
            <motion.div key="typesel" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div
                style={{
                  borderRadius: 22,
                  padding: "36px 32px",
                  background: mode === "dark" ? theme.card : theme.surface,
                  border: `1px solid ${theme.border}`,
                  marginBottom: 20,
                }}
              >
                <h3 style={{ fontSize: 18, fontWeight: 700, color: theme.text, marginBottom: 6 }}>Select document type</h3>
                <p style={{ color: theme.textSec, fontSize: 13, marginBottom: 28 }}>
                  Your selected sector will be paired with the document type for dashboard tracking and approval review.
                </p>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 12 }}>
                  {DOC_TYPES.map((type) => (
                    <motion.button
                      key={type}
                      whileHover={{ scale: 1.03, borderColor: theme.accent }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => setDocType(type)}
                      style={{
                        padding: "18px 14px",
                        borderRadius: 14,
                        background: docType === type ? theme.accentLo : mode === "dark" ? "#ffffff04" : "#f6f9ff",
                        border: `1.5px solid ${docType === type ? theme.accent : theme.border}`,
                        color: docType === type ? theme.accent : theme.textSec,
                        fontSize: 13,
                        fontWeight: 600,
                        textAlign: "center",
                        display: "grid",
                        gap: 10,
                        justifyItems: "center",
                      }}
                    >
                      <div
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 10,
                          background: docType === type ? `${theme.accent}22` : `${theme.textMut}11`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: docType === type ? theme.accent : theme.textMut,
                        }}
                      >
                        <FileText size={17} />
                      </div>
                      {type}
                    </motion.button>
                  ))}
                </div>
              </div>

              <div style={{ display: "flex", gap: 12 }}>
                <motion.button
                  onClick={advance}
                  disabled={!docType}
                  whileHover={docType ? { scale: 1.03 } : {}}
                  style={{
                    flex: 1,
                    padding: "13px",
                    borderRadius: 11,
                    background: docType ? theme.grad : theme.border,
                    border: "none",
                    color: docType ? "#fff" : theme.textMut,
                    fontSize: 14,
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    cursor: docType ? "pointer" : "not-allowed",
                  }}
                >
                  Select Template <ChevronRight size={16} />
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
                  Built-in document templates and admin-added sector templates are both available here before you generate the tracked output.
                </p>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 16 }}>
                  {templateOptions.map((templateOption, index) => {
                    const templateName = templateOption.name;
                    const previewColors = [theme.accent, theme.violet, theme.teal];

                    return (
                      <motion.button
                        key={templateName}
                        whileHover={{ scale: 1.03, y: -3 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => setTemplate(templateName)}
                        style={{
                          padding: 0,
                          borderRadius: 16,
                          overflow: "hidden",
                          border: `2px solid ${template === templateName ? previewColors[index % 3] : theme.border}`,
                          background: "none",
                          textAlign: "left",
                          cursor: "pointer",
                        }}
                      >
                        <div
                          style={{
                            height: 120,
                            background: theme.bgAlt,
                            padding: 14,
                            position: "relative",
                            borderBottom: `1px solid ${theme.border}`,
                          }}
                        >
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
                        <div style={{ padding: "12px 14px", background: mode === "dark" ? theme.card : theme.surface }}>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                            <div style={{ fontSize: 13, fontWeight: 700, color: theme.text }}>{templateName}</div>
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
                  onClick={() => setStage("typesel")}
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
                    {docType} - {template}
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
                  <div style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", maxWidth: 560, margin: "0 auto" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 28, paddingBottom: 20, borderBottom: `2px solid ${theme.accent}` }}>
                      <div>
                        <div style={{ fontSize: 24, fontWeight: 900, letterSpacing: "-0.5px", color: theme.text, textTransform: "uppercase" }}>
                          {docType}
                        </div>
                        <div style={{ color: theme.accent, fontSize: 13, fontWeight: 600, marginTop: 3 }}>{currentDocument.id}</div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontWeight: 800, fontSize: 15, color: theme.text }}>{fields["Company Name"]}</div>
                        <div style={{ fontSize: 12, color: theme.textMut, marginTop: 2 }}>{currentDocument.sectorLabel} workflow</div>
                      </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 24 }}>
                      {[
                        ["Bill To", fields["Client Name"]],
                        ["Service", fields.Service],
                        ["Issue Date", fields["Issue Date"]],
                        ["Due Date", fields["Due Date"]],
                      ].map(([key, value]) => (
                        <div key={key}>
                          <div style={{ fontSize: 10, color: theme.textMut, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>{key}</div>
                          {editMode ? (
                            <input
                              value={value || ""}
                              readOnly
                              style={{
                                fontSize: 13,
                                fontWeight: 600,
                                color: theme.text,
                                background: "none",
                                border: `1px solid ${theme.accent}44`,
                                borderRadius: 5,
                                padding: "4px 8px",
                                width: "100%",
                                outline: "none",
                              }}
                            />
                          ) : (
                            <div style={{ fontSize: 13, fontWeight: 600, color: theme.text }}>{value}</div>
                          )}
                        </div>
                      ))}
                    </div>

                    <div style={{ borderRadius: 10, overflow: "hidden", border: `1px solid ${theme.border}`, marginBottom: 20 }}>
                      <div style={{ background: theme.accentLo, padding: "10px 16px", display: "grid", gridTemplateColumns: "1fr auto", gap: 16 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: theme.accent, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                          Description
                        </span>
                        <span style={{ fontSize: 11, fontWeight: 700, color: theme.accent, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                          Amount
                        </span>
                      </div>
                      {[
                        ["Professional Services", fields.Amount],
                        ["GST (18%)", fields["Tax (GST 18%)"]],
                      ].map(([label, value], index) => (
                        <div key={index} style={{ padding: "10px 16px", display: "grid", gridTemplateColumns: "1fr auto", borderTop: `1px solid ${theme.border}` }}>
                          <span style={{ fontSize: 13, color: theme.textSec }}>{label}</span>
                          <span style={{ fontSize: 13, color: theme.text, fontWeight: 600 }}>{value}</span>
                        </div>
                      ))}
                      <div style={{ padding: "12px 16px", borderTop: `2px solid ${theme.border}`, display: "grid", gridTemplateColumns: "1fr auto", background: mode === "dark" ? "#ffffff05" : "#f4f7fd" }}>
                        <span style={{ fontWeight: 800, fontSize: 14, color: theme.text }}>Total Due</span>
                        <span style={{ fontWeight: 800, fontSize: 16, color: theme.accent }}>{fields["Total Due"]}</span>
                      </div>
                    </div>

                    <div style={{ padding: "14px 16px", borderRadius: 10, background: theme.accentLo, border: `1px solid ${theme.accent}22` }}>
                      <div style={{ fontSize: 11, color: theme.textMut, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>Payment Terms</div>
                      <div style={{ fontSize: 13, color: theme.textSec }}>
                        {fields["Payment Terms"]} · {fields["Bank Account"]}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <motion.button
                  whileHover={{ scale: 1.03, y: -1 }}
                  whileTap={{ scale: 0.97 }}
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
