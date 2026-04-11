import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BarChart2,
  ChevronDown,
  Cpu,
  Eye,
  Globe,
  Layers,
  Shield,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import AIVisualization from "../components/AIVisualization";
import ParallaxBlob from "../components/ParallaxBlob";
import Reveal from "../components/Reveal";
import { ROLE_LABELS } from "../lib/localDb";
import { getTheme } from "../theme";

export default function HomePage({ mode, setPage, user }) {
  const theme = getTheme(mode);
  const [showHeroAd, setShowHeroAd] = useState(true);
  const [showBottomAd, setShowBottomAd] = useState(true);

  const features = [
    {
      icon: <Cpu size={20} />,
      title: "RAG-Powered",
      desc: "Retrieval-augmented generation extracts precise fields from any document structure.",
      color: theme.accent,
    },
    {
      icon: <Zap size={20} />,
      title: "Sub-2s Processing",
      desc: "Parallel inference pipelines return structured output in under two seconds.",
      color: theme.violet,
    },
    {
      icon: <Shield size={20} />,
      title: "SOC 2 Compliant",
      desc: "End-to-end encryption. Zero data retention post-processing.",
      color: theme.teal,
    },
    {
      icon: <Globe size={20} />,
      title: "Multi-format Export",
      desc: "DOCX, PDF, or JSON — ready for any downstream system or workflow.",
      color: theme.success,
    },
    {
      icon: <Layers size={20} />,
      title: "50+ Templates",
      desc: "Institutional templates across Legal, Finance, and Operations sectors.",
      color: theme.accent,
    },
    {
      icon: <BarChart2 size={20} />,
      title: "Audit Trail",
      desc: "Every extraction logged with confidence scores for compliance review.",
      color: theme.violet,
    },
  ];

  return (
    <div style={{ position: "relative", overflow: "hidden" }}>
      {showHeroAd && (
        <motion.div
          initial={{ opacity: 0, y: -18 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            position: "fixed",
            top: 84,
            right: 24,
            zIndex: 950,
            width: "min(360px, calc(100vw - 32px))",
            borderRadius: 22,
            padding: "18px 18px 16px",
            background: mode === "dark" ? "rgba(10,16,30,0.96)" : "rgba(255,251,244,0.96)",
            border: `1px solid ${theme.border}`,
            boxShadow: theme.shadow,
            backdropFilter: "blur(18px)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, color: theme.accent, letterSpacing: "0.12em" }}>SPONSORED</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: theme.text, marginTop: 8 }}>MintFlow Pro</div>
              <div style={{ color: theme.textSec, fontSize: 13, lineHeight: 1.7, marginTop: 8 }}>
                Fake ad banner: automate invoice follow-ups, founder reminders, and approval nudges in one click.
              </div>
            </div>
            <button
              onClick={() => setShowHeroAd(false)}
              style={{
                width: 34,
                height: 34,
                borderRadius: 999,
                border: `1px solid ${theme.border}`,
                background: "transparent",
                color: theme.textSec,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <X size={16} />
            </button>
          </div>
          <button
            style={{
              marginTop: 14,
              width: "100%",
              padding: "11px 14px",
              borderRadius: 12,
              border: "none",
              background: theme.grad,
              color: "#fff",
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            Try Sponsored Demo
          </button>
        </motion.div>
      )}

      <section
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          padding: "110px 24px 80px",
          position: "relative",
        }}
      >
        <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 0 }}>
          <ParallaxBlob
            x={-8}
            y={10}
            size={500}
            color={mode === "dark" ? "rgba(79,142,247,0.07)" : "rgba(37,99,235,0.06)"}
            speed={0.15}
          />
          <ParallaxBlob
            x={70}
            y={-10}
            size={400}
            color={mode === "dark" ? "rgba(155,109,255,0.07)" : "rgba(124,58,237,0.05)"}
            speed={0.2}
          />
          <ParallaxBlob
            x={40}
            y={60}
            size={300}
            color={mode === "dark" ? "rgba(52,211,160,0.05)" : "rgba(13,148,136,0.04)"}
            speed={0.1}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundImage:
                mode === "dark"
                  ? "linear-gradient(rgba(255,255,255,0.018) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.018) 1px, transparent 1px)"
                  : "linear-gradient(rgba(0,0,0,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.04) 1px, transparent 1px)",
              backgroundSize: "64px 64px",
            }}
          />
        </div>

        <div
          style={{
            maxWidth: 1180,
            margin: "0 auto",
            width: "100%",
            display: "flex",
            gap: 60,
            alignItems: "center",
            position: "relative",
            zIndex: 1,
          }}
        >
          <div style={{ flex: "1 1 0", minWidth: 0 }}>
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
            >
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "5px 14px 5px 8px",
                  borderRadius: 100,
                  background: theme.accentLo,
                  border: `1px solid ${theme.accent}33`,
                  marginBottom: 24,
                }}
              >
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 6, ease: "linear" }}
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: "50%",
                    background: theme.grad,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Sparkles size={10} color="#fff" />
                </motion.div>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: theme.accent,
                    letterSpacing: "0.04em",
                  }}
                >
                  AI DOCUMENT AUTOMATION PLATFORM
                </span>
              </div>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.2 }}
              style={{
                fontFamily: "'Plus Jakarta Sans', sans-serif",
                fontSize: "clamp(38px, 5.5vw, 68px)",
                fontWeight: 800,
                lineHeight: 1.05,
                letterSpacing: "-2.5px",
                color: theme.text,
                marginBottom: 22,
              }}
            >
              AI-Powered
              <br />
              <span
                style={{
                  background: theme.gradText,
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                }}
              >
                Document
              </span>
              <br />
              Automation
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.32 }}
              style={{
                fontSize: 17,
                color: theme.textSec,
                lineHeight: 1.75,
                maxWidth: 460,
                marginBottom: 38,
              }}
            >
              Upload Once, Generate all!
            </motion.p>

            {user && (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.38 }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "9px 14px",
                  borderRadius: 999,
                  background: theme.accentLo,
                  border: `1px solid ${theme.accent}33`,
                  color: theme.accent,
                  fontSize: 13,
                  fontWeight: 700,
                  marginBottom: 24,
                }}
              >
                Welcome back, {user.name.split(" ")[0]} · {ROLE_LABELS[user.role]}
              </motion.div>
            )}

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.44 }}
              style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 52 }}
            >
              <motion.button
                onClick={() => setPage("upload")}
                whileHover={{ scale: 1.04, y: -2, boxShadow: `0 12px 40px ${theme.accentGlow}` }}
                whileTap={{ scale: 0.97 }}
                style={{
                  padding: "14px 28px",
                  borderRadius: 11,
                  background: theme.grad,
                  border: "none",
                  color: "#fff",
                  fontSize: 15,
                  fontWeight: 700,
                  boxShadow: `0 6px 28px ${theme.accentGlow}`,
                  display: "flex",
                  alignItems: "center",
                  gap: 9,
                }}
              >
                {user ? "Create Tracked Output" : "Start Minting"} <ArrowRight size={16} />
              </motion.button>

              <motion.button
                onClick={() => setPage(user ? "profile" : "templates")}
                whileHover={{ scale: 1.02, borderColor: theme.accent }}
                style={{
                  padding: "14px 24px",
                  borderRadius: 11,
                  cursor: "pointer",
                  background: "transparent",
                  border: `1px solid ${theme.border}`,
                  color: theme.text,
                  fontSize: 15,
                  fontWeight: 500,
                  display: "flex",
                  alignItems: "center",
                  gap: 9,
                }}
              >
                <Eye size={15} /> {user ? "Open Dashboard" : "View Templates"}
              </motion.button>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.7 }}
              style={{ display: "flex", gap: 36, flexWrap: "wrap" }}
            >
              {[
                ["500+", "Teams using DocuMint"],
                ["98.7%", "Extraction accuracy"],
                ["1.4s", "Avg processing time"],
              ].map(([value, label]) => (
                <div key={label}>
                  <div
                    style={{
                      fontSize: 26,
                      fontWeight: 800,
                      color: theme.text,
                      letterSpacing: "-0.8px",
                    }}
                  >
                    {value}
                  </div>
                  <div style={{ fontSize: 12, color: theme.textMut, marginTop: 3 }}>{label}</div>
                </div>
              ))}
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, delay: 0.35, ease: [0.16, 1, 0.3, 1] }}
            style={{ flex: "0 0 440px", minWidth: 0 }}
          >
            <AIVisualization mode={mode} />
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.4 }}
          style={{
            position: "absolute",
            bottom: 32,
            left: "50%",
            transform: "translateX(-50%)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 7,
            color: theme.textMut,
            cursor: "pointer",
          }}
          onClick={() => window.scrollBy({ top: window.innerHeight * 0.8, behavior: "smooth" })}
        >
          <span style={{ fontSize: 10, letterSpacing: "0.15em", fontWeight: 700 }}>SCROLL</span>
          <motion.div animate={{ y: [0, 5, 0] }} transition={{ repeat: Infinity, duration: 1.8, ease: "easeInOut" }}>
            <ChevronDown size={17} />
          </motion.div>
        </motion.div>
      </section>

      {showBottomAd && (
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            position: "fixed",
            left: 18,
            right: 18,
            bottom: 18,
            zIndex: 920,
            borderRadius: 18,
            padding: "14px 18px",
            background: mode === "dark" ? "rgba(11,18,32,0.96)" : "rgba(248,251,255,0.97)",
            border: `1px solid ${theme.border}`,
            boxShadow: theme.shadow,
            backdropFilter: "blur(16px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: theme.violet, letterSpacing: "0.12em" }}>PROMOTED PANEL</div>
            <div style={{ color: theme.text, fontSize: 15, fontWeight: 700, marginTop: 4 }}>
              Fake bottom ad: Launch 3 sector templates free this week
            </div>
            <div style={{ color: theme.textSec, fontSize: 13, marginTop: 4 }}>
              Add thumbnail-rich templates for finance, legal, and manufacturing workflows.
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              style={{
                padding: "10px 14px",
                borderRadius: 11,
                border: "none",
                background: theme.grad,
                color: "#fff",
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              Claim Offer
            </button>
            <button
              onClick={() => setShowBottomAd(false)}
              style={{
                width: 36,
                height: 36,
                borderRadius: 999,
                border: `1px solid ${theme.border}`,
                background: "transparent",
                color: theme.textSec,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <X size={16} />
            </button>
          </div>
        </motion.div>
      )}

      <section style={{ padding: "100px 24px", position: "relative" }}>
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background:
              mode === "dark"
                ? "linear-gradient(180deg, transparent, rgba(79,142,247,0.03) 50%, transparent)"
                : "linear-gradient(180deg, transparent, rgba(37,99,235,0.02) 50%, transparent)",
          }}
        />
        <div style={{ maxWidth: 1180, margin: "0 auto", position: "relative", zIndex: 1 }}>
          <Reveal>
            <div style={{ textAlign: "center", marginBottom: 60 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: theme.accent,
                  letterSpacing: "0.12em",
                  marginBottom: 14,
                }}
              >
                CAPABILITIES
              </div>
              <h2
                style={{
                  fontFamily: "'Plus Jakarta Sans', sans-serif",
                  fontSize: "clamp(28px, 4vw, 46px)",
                  fontWeight: 800,
                  color: theme.text,
                  letterSpacing: "-1.5px",
                }}
              >
                Built for document-heavy workflows
              </h2>
            </div>
          </Reveal>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(310px, 1fr))", gap: 18 }}>
            {features.map((feature, index) => (
              <Reveal key={feature.title} delay={index * 0.07}>
                <motion.div
                  whileHover={{
                    y: -5,
                    borderColor: `${feature.color}55`,
                    boxShadow: `0 20px 50px ${feature.color}14`,
                  }}
                  style={{
                    padding: "28px 26px",
                    borderRadius: 18,
                    background: mode === "dark" ? theme.card : theme.surface,
                    border: `1px solid ${theme.border}`,
                    transition: "all 0.3s ease",
                  }}
                >
                  <div
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 13,
                      marginBottom: 18,
                      background: `${feature.color}18`,
                      border: `1px solid ${feature.color}33`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: feature.color,
                    }}
                  >
                    {feature.icon}
                  </div>
                  <h3
                    style={{
                      fontSize: 16,
                      fontWeight: 700,
                      color: theme.text,
                      marginBottom: 9,
                      letterSpacing: "-0.3px",
                    }}
                  >
                    {feature.title}
                  </h3>
                  <p style={{ fontSize: 14, color: theme.textSec, lineHeight: 1.7 }}>{feature.desc}</p>
                </motion.div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section style={{ padding: "80px 24px" }}>
        <div style={{ maxWidth: 780, margin: "0 auto" }}>
          <Reveal>
            <motion.div
              whileHover={{ boxShadow: `0 32px 80px ${theme.accentGlow}` }}
              style={{
                padding: "64px 56px",
                borderRadius: 28,
                textAlign: "center",
                background: mode === "dark" ? theme.card : theme.surface,
                border: `1px solid ${theme.border}`,
                position: "relative",
                overflow: "hidden",
                transition: "box-shadow 0.4s ease",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  height: 2,
                  background: theme.grad,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  pointerEvents: "none",
                  background: theme.gradSoft,
                  opacity: 0.4,
                }}
              />
              <div style={{ position: "relative", zIndex: 1 }}>
                <h2
                  style={{
                    fontFamily: "'Plus Jakarta Sans', sans-serif",
                    fontSize: "clamp(24px, 3vw, 40px)",
                    fontWeight: 800,
                    color: theme.text,
                    letterSpacing: "-1px",
                    marginBottom: 14,
                  }}
                >
                  Ready to mint your first document?
                </h2>
                <p style={{ fontSize: 16, color: theme.textSec, marginBottom: 32 }}>
                  Join 500+ teams automating their document workflows today.
                </p>
                <motion.button
                  onClick={() => setPage("upload")}
                  whileHover={{ scale: 1.04, y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  style={{
                    padding: "14px 32px",
                    borderRadius: 11,
                    background: theme.grad,
                    border: "none",
                    color: "#fff",
                    fontSize: 15,
                    fontWeight: 700,
                    boxShadow: `0 8px 32px ${theme.accentGlow}`,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 9,
                  }}
                >
                  Start Minting for Free <ArrowRight size={16} />
                </motion.button>
              </div>
            </motion.div>
          </Reveal>
        </div>
      </section>

      <footer style={{ borderTop: `1px solid ${theme.border}`, padding: "36px 24px" }}>
        <div
          style={{
            maxWidth: 1180,
            margin: "0 auto",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 16,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <div
              style={{
                width: 26,
                height: 26,
                borderRadius: 7,
                background: theme.grad,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Sparkles size={13} color="#fff" />
            </div>
            <span style={{ fontWeight: 800, fontSize: 15, color: theme.text }}>DocuMint</span>
          </div>
          <div style={{ color: theme.textMut, fontSize: 12 }}>© 2026 DocuMint Made with SHIV.</div>
          <div style={{ display: "flex", gap: 20 }}>
            {["Privacy", "Terms", "API", "Docs", "Status"].map((linkLabel) => (
              <span
                key={linkLabel}
                style={{ color: theme.textMut, fontSize: 12, cursor: "pointer" }}
                onMouseEnter={(event) => {
                  event.target.style.color = theme.accent;
                }}
                onMouseLeave={(event) => {
                  event.target.style.color = theme.textMut;
                }}
              >
                {linkLabel}
              </span>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
