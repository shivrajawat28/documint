import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Moon,
  Settings,
  Sparkles,
  Sun,
  User,
} from "lucide-react";
import { ROLE_LABELS } from "../lib/localDb";
import { getTheme } from "../theme";

export default function Navbar({ page, setPage, mode, setMode, user, onLogout }) {
  const theme = getTheme(mode);
  const [scrolled, setScrolled] = useState(false);
  const [dropOpen, setDropOpen] = useState(false);
  const dropRef = useRef(null);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 24);

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (dropRef.current && !dropRef.current.contains(event.target)) {
        setDropOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  const navLinks = user
    ? [
        { id: "home", label: "Home" },
        { id: "upload", label: "Upload" },
        { id: "templates", label: "Templates" },
        { id: "profile", label: user.role === "administrator" ? "Dashboard" : "Profile" },
      ]
    : [
        { id: "home", label: "Home" },
        { id: "upload", label: "Upload" },
        { id: "templates", label: "Templates" },
      ];

  return (
    <motion.nav
      initial={{ y: -72, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 800,
        height: 68,
        background: scrolled ? theme.navBg : "transparent",
        backdropFilter: scrolled ? "blur(24px) saturate(1.8)" : "none",
        borderBottom: scrolled ? `1px solid ${theme.border}` : "1px solid transparent",
        transition: "all 0.35s ease",
        display: "flex",
        alignItems: "center",
      }}
    >
      <div
        style={{
          maxWidth: 1180,
          margin: "0 auto",
          width: "100%",
          padding: "0 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <button
          onClick={() => setPage(user?.role === "administrator" ? "profile" : "home")}
          style={{
            background: "none",
            border: "none",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <motion.div
            whileHover={{ rotate: 15, scale: 1.1 }}
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: theme.grad,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: `0 0 24px ${theme.accentGlow}`,
            }}
          >
            <Sparkles size={17} color="#fff" />
          </motion.div>
          <span
            style={{
              fontFamily: "'Plus Jakarta Sans', sans-serif",
              fontWeight: 800,
              fontSize: 19,
              letterSpacing: "-0.5px",
              color: theme.text,
            }}
          >
            Docu
            <span
              style={{
                background: theme.gradText,
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              Mint
            </span>
          </span>
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
          {navLinks.map(({ id, label }) => (
            <motion.button
              key={id}
              onClick={() => setPage(id)}
              whileHover={{ scale: 1.02 }}
              style={{
                padding: "7px 16px",
                borderRadius: 8,
                border: "none",
                background: page === id ? theme.accentLo : "transparent",
                color: page === id ? theme.accent : theme.textSec,
                fontSize: 14,
                fontWeight: 500,
              }}
            >
              {label}
            </motion.button>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <motion.button
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.94 }}
            onClick={() => setMode((currentMode) => (currentMode === "dark" ? "light" : "dark"))}
            style={{
              width: 36,
              height: 36,
              borderRadius: 9,
              border: `1px solid ${theme.border}`,
              background: theme.accentLo,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: theme.accent,
            }}
          >
            {mode === "dark" ? <Sun size={15} /> : <Moon size={15} />}
          </motion.button>

          {user ? (
            <div ref={dropRef} style={{ position: "relative" }}>
              <motion.button
                whileHover={{ scale: 1.02 }}
                onClick={() => setDropOpen((open) => !open)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 9,
                  padding: "6px 12px 6px 6px",
                  borderRadius: 40,
                  border: `1px solid ${theme.border}`,
                  background: theme.card,
                  color: theme.text,
                }}
              >
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: "50%",
                    background: theme.grad,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 12,
                    fontWeight: 700,
                    color: "#fff",
                  }}
                >
                  {user.name?.[0]?.toUpperCase() || "U"}
                </div>
                <span style={{ fontSize: 13, fontWeight: 600 }}>Hi, {user.name?.split(" ")[0]}</span>
                <ChevronDown size={13} color={theme.textSec} />
              </motion.button>

              <AnimatePresence>
                {dropOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ duration: 0.2 }}
                    style={{
                      position: "absolute",
                      top: "calc(100% + 10px)",
                      right: 0,
                      width: 240,
                      borderRadius: 14,
                      background: theme.card,
                      border: `1px solid ${theme.border}`,
                      boxShadow: theme.shadow,
                      overflow: "hidden",
                      zIndex: 999,
                    }}
                  >
                    <div style={{ padding: "14px 16px", borderBottom: `1px solid ${theme.border}` }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: theme.text }}>{user.name}</div>
                      <div style={{ fontSize: 11, color: theme.textMut, marginTop: 2 }}>{user.email}</div>
                      <div
                        style={{
                          marginTop: 10,
                          display: "inline-flex",
                          padding: "4px 9px",
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 700,
                          color: theme.accent,
                          border: `1px solid ${theme.accent}33`,
                          background: theme.accentLo,
                        }}
                      >
                        {ROLE_LABELS[user.role]}
                      </div>
                    </div>
                    {[
                      {
                        icon: <User size={14} />,
                        label: "Profile",
                        fn: () => {
                          setPage("profile");
                          setDropOpen(false);
                        },
                      },
                      {
                        icon: <LayoutDashboard size={14} />,
                        label: user.role === "administrator" ? "Admin Dashboard" : "Dashboard",
                        fn: () => {
                          setPage("profile");
                          setDropOpen(false);
                        },
                      },
                      {
                        icon: <Settings size={14} />,
                        label: "Settings",
                        fn: () => {
                          setPage("profile");
                          setDropOpen(false);
                        },
                      },
                      {
                        icon: <LogOut size={14} />,
                        label: "Logout",
                        fn: () => {
                          onLogout();
                          setDropOpen(false);
                        },
                        danger: true,
                      },
                    ].map(({ icon, label, fn, danger }) => (
                      <button
                        key={label}
                        onClick={fn}
                        style={{
                          width: "100%",
                          padding: "11px 16px",
                          background: "none",
                          border: "none",
                          textAlign: "left",
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          color: danger ? theme.danger : theme.textSec,
                          fontSize: 13,
                          fontWeight: 500,
                        }}
                        onMouseEnter={(event) => {
                          event.currentTarget.style.background = danger ? theme.dangerLo : theme.accentLo;
                        }}
                        onMouseLeave={(event) => {
                          event.currentTarget.style.background = "transparent";
                        }}
                      >
                        {icon} {label}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <motion.button
              whileHover={{ scale: 1.04, y: -1 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setPage("auth")}
              style={{
                padding: "9px 20px",
                borderRadius: 9,
                background: theme.grad,
                border: "none",
                color: "#fff",
                fontSize: 13,
                fontWeight: 700,
                boxShadow: `0 4px 20px ${theme.accentGlow}`,
                display: "flex",
                alignItems: "center",
                gap: 7,
              }}
            >
              Get Started <ArrowRight size={14} />
            </motion.button>
          )}
        </div>
      </div>
    </motion.nav>
  );
}
