import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BarChart2, Code, Factory, FilePlus, Scale } from "lucide-react";
import ParallaxBlob from "../components/ParallaxBlob";
import Reveal from "../components/Reveal";
import { getTheme } from "../theme";

export default function TemplatesPage({ mode, setPage }) {
  const theme = getTheme(mode);
  const sectors = [
    {
      label: "Technology",
      icon: <Code size={18} />,
      color: theme.accent,
      templates: ["SaaS MSA", "API License", "Developer NDA", "IP Assignment", "EULA Template", "Data Processing Addendum"],
    },
    {
      label: "Legal",
      icon: <Scale size={18} />,
      color: theme.violet,
      templates: ["MoU Template", "Service Agreement", "Equity Term Sheet", "Arbitration Clause", "NDA Template", "Shareholder Agreement"],
    },
    {
      label: "Manufacturing",
      icon: <Factory size={18} />,
      color: theme.teal,
      templates: ["Work Order", "Quality Spec", "Supply Agreement", "ISO Checklist", "Purchase Order", "Vendor Contract"],
    },
    {
      label: "Finance",
      icon: <BarChart2 size={18} />,
      color: theme.success,
      templates: ["Invoice Template", "Expense Report", "Budget Proposal", "Audit Report", "Payment Schedule", "Financial Statement"],
    },
  ];
  const [active, setActive] = useState(0);

  return (
    <div style={{ minHeight: "100vh", padding: "100px 24px 80px", position: "relative" }}>
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 0, overflow: "hidden" }}>
        <ParallaxBlob
          x={60}
          y={-5}
          size={400}
          color={mode === "dark" ? "rgba(155,109,255,0.06)" : "rgba(124,58,237,0.04)"}
          speed={0.12}
        />
        <ParallaxBlob
          x={-5}
          y={40}
          size={300}
          color={mode === "dark" ? "rgba(79,142,247,0.05)" : "rgba(37,99,235,0.04)"}
          speed={0.08}
        />
      </div>
      <div style={{ maxWidth: 1100, margin: "0 auto", position: "relative", zIndex: 1 }}>
        <Reveal>
          <div style={{ textAlign: "center", marginBottom: 52 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: theme.accent,
                letterSpacing: "0.12em",
                marginBottom: 12,
              }}
            >
              TEMPLATE LIBRARY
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
              Institutional{" "}
              <span
                style={{
                  background: theme.gradText,
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                }}
              >
                Templates
              </span>
            </h1>
            <p style={{ color: theme.textSec, fontSize: 15, maxWidth: 500, margin: "0 auto" }}>
              Battle-tested templates across four major sectors. Select any to use as your starting point.
            </p>
          </div>
        </Reveal>

        <Reveal delay={0.1}>
          <div style={{ display: "flex", gap: 10, marginBottom: 32, flexWrap: "wrap" }}>
            {sectors.map((sector, index) => (
              <motion.button
                key={sector.label}
                onClick={() => setActive(index)}
                whileHover={{ scale: 1.03 }}
                style={{
                  padding: "10px 22px",
                  borderRadius: 11,
                  background: active === index ? `${sector.color}18` : "transparent",
                  border: `1px solid ${active === index ? `${sector.color}55` : theme.border}`,
                  color: active === index ? sector.color : theme.textSec,
                  fontSize: 13,
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  transition: "all 0.2s",
                }}
              >
                {sector.icon} {sector.label}
              </motion.button>
            ))}
          </div>
        </Reveal>

        <AnimatePresence mode="wait">
          <motion.div
            key={active}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.3 }}
            style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 16 }}
          >
            {sectors[active].templates.map((templateName, index) => (
              <motion.div
                key={templateName}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.06 }}
                whileHover={{
                  y: -5,
                  borderColor: `${sectors[active].color}77`,
                  boxShadow: `0 16px 48px ${sectors[active].color}14`,
                }}
                style={{
                  padding: "22px 18px",
                  borderRadius: 16,
                  background: mode === "dark" ? theme.card : theme.surface,
                  border: `1px solid ${theme.border}`,
                  cursor: "pointer",
                  transition: "all 0.25s",
                }}
                onClick={() => setPage("upload")}
              >
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 10,
                    marginBottom: 14,
                    background: `${sectors[active].color}15`,
                    border: `1px solid ${sectors[active].color}33`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: sectors[active].color,
                  }}
                >
                  <FilePlus size={17} />
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: theme.text, marginBottom: 6 }}>{templateName}</div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    color: sectors[active].color,
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  Use Template <ArrowRight size={11} />
                </div>
              </motion.div>
            ))}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
