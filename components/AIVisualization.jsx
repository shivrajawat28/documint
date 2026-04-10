import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Cpu, FileCheck, Layers, Loader, Upload } from "lucide-react";
import { getTheme } from "../theme";

export default function AIVisualization({ mode }) {
  const theme = getTheme(mode);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const intervalId = setInterval(() => setTick((currentTick) => currentTick + 1), 2000);
    return () => clearInterval(intervalId);
  }, []);

  const pipeline = [
    { label: "Document Input", color: theme.accent, icon: <Upload size={14} /> },
    { label: "RAG Extraction", color: theme.violet, icon: <Cpu size={14} /> },
    { label: "Schema Mapping", color: theme.teal, icon: <Layers size={14} /> },
    { label: "DOCX Output", color: theme.success, icon: <FileCheck size={14} /> },
  ];

  const floatingMetrics = [
    { label: "Accuracy", val: "98.7%", color: theme.success, pos: { top: "8%", right: "0%" } },
    { label: "Avg Speed", val: "1.4s", color: theme.accent, pos: { top: "52%", left: "-4%" } },
    { label: "Templates", val: "50+", color: theme.violet, pos: { bottom: "10%", right: "2%" } },
  ];

  return (
    <div style={{ position: "relative", width: "100%", height: 480, userSelect: "none" }}>
      <div
        style={{
          position: "absolute",
          top: "20%",
          left: "30%",
          width: 280,
          height: 280,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${theme.accentGlow} 0%, transparent 70%)`,
          filter: "blur(50px)",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: "15%",
          right: "20%",
          width: 180,
          height: 180,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${theme.violetLo} 0%, transparent 70%)`,
          filter: "blur(40px)",
          pointerEvents: "none",
        }}
      />

      <div
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          display: "flex",
          flexDirection: "column",
          gap: 0,
          alignItems: "center",
          width: 260,
        }}
      >
        {pipeline.map((step, index) => (
          <div
            key={step.label}
            style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}
          >
            <motion.div
              initial={{ opacity: 0, x: index % 2 === 0 ? -20 : 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.2, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{ scale: 1.04, x: 4 }}
              style={{
                width: "100%",
                padding: "14px 18px",
                borderRadius: 14,
                background: mode === "dark" ? theme.card : theme.surface,
                border: `1px solid ${
                  tick % pipeline.length === index ? `${step.color}66` : theme.border
                }`,
                display: "flex",
                alignItems: "center",
                gap: 12,
                boxShadow:
                  tick % pipeline.length === index
                    ? `0 0 0 1px ${step.color}33, 0 8px 32px ${step.color}22`
                    : theme.shadowSm,
                transition: "all 0.4s ease",
              }}
            >
              <motion.div
                animate={tick % pipeline.length === index ? { scale: [1, 1.2, 1] } : {}}
                transition={{ duration: 0.6 }}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  flexShrink: 0,
                  background: `${step.color}18`,
                  border: `1px solid ${step.color}33`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: step.color,
                }}
              >
                {step.icon}
              </motion.div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: theme.text }}>{step.label}</div>
                <div style={{ fontSize: 11, color: theme.textMut, marginTop: 1 }}>
                  {tick % pipeline.length === index ? (
                    <motion.span
                      animate={{ opacity: [1, 0.4, 1] }}
                      transition={{ repeat: Infinity, duration: 1 }}
                      style={{ color: step.color }}
                    >
                      ● Active
                    </motion.span>
                  ) : index < tick % pipeline.length ? (
                    "✓ Done"
                  ) : (
                    "Waiting"
                  )}
                </div>
              </div>
              {tick % pipeline.length === index && (
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
                  style={{ marginLeft: "auto", color: step.color }}
                >
                  <Loader size={13} />
                </motion.div>
              )}
            </motion.div>
            {index < pipeline.length - 1 && (
              <motion.div
                style={{
                  width: 2,
                  height: 18,
                  background: `linear-gradient(180deg, ${pipeline[index].color}66, ${pipeline[index + 1].color}33)`,
                  borderRadius: 2,
                }}
                animate={{ opacity: [0.4, 1, 0.4] }}
                transition={{ repeat: Infinity, duration: 2, delay: index * 0.3 }}
              />
            )}
          </div>
        ))}
      </div>

      {floatingMetrics.map((metric, index) => (
        <motion.div
          key={metric.label}
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1, y: [0, -5, 0] }}
          transition={{
            opacity: { delay: 0.8 + index * 0.15, duration: 0.5 },
            scale: { delay: 0.8 + index * 0.15, duration: 0.5 },
            y: { delay: index * 0.5, duration: 3, repeat: Infinity, ease: "easeInOut" },
          }}
          style={{
            position: "absolute",
            ...metric.pos,
            padding: "10px 14px",
            borderRadius: 12,
            background: mode === "dark" ? theme.card : theme.surface,
            border: `1px solid ${metric.color}33`,
            backdropFilter: "blur(12px)",
            boxShadow: "0 4px 20px rgba(0,0,0,0.15)",
            minWidth: 110,
          }}
        >
          <div
            style={{
              fontSize: 18,
              fontWeight: 800,
              color: metric.color,
              fontFamily: "'Plus Jakarta Sans', sans-serif",
            }}
          >
            {metric.val}
          </div>
          <div style={{ fontSize: 11, color: theme.textMut, marginTop: 1 }}>{metric.label}</div>
        </motion.div>
      ))}
    </div>
  );
}
