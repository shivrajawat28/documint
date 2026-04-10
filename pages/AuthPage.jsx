import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Check,
  Loader,
  LogIn,
  Lock,
  Mail,
  Shield,
  Sparkles,
  User,
  UserPlus,
} from "lucide-react";
import FormField from "../components/FormField";
import ParallaxBlob from "../components/ParallaxBlob";
import {
  DEMO_ACCOUNTS,
  ROLE_LABELS,
  ROLE_OPTIONS,
  getLandingPageForUser,
  registerUser,
  signInUser,
} from "../lib/localDb";
import { getTheme } from "../theme";

export default function AuthPage({ mode, onAuthSuccess }) {
  const theme = getTheme(mode);
  const [isLogin, setIsLogin] = useState(true);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "user" });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [successUser, setSuccessUser] = useState(null);
  const submitTimeoutRef = useRef(null);
  const redirectTimeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      if (submitTimeoutRef.current) {
        clearTimeout(submitTimeoutRef.current);
      }

      if (redirectTimeoutRef.current) {
        clearTimeout(redirectTimeoutRef.current);
      }
    };
  }, []);

  const clearPendingTimeouts = () => {
    if (submitTimeoutRef.current) {
      clearTimeout(submitTimeoutRef.current);
      submitTimeoutRef.current = null;
    }

    if (redirectTimeoutRef.current) {
      clearTimeout(redirectTimeoutRef.current);
      redirectTimeoutRef.current = null;
    }
  };

  const resetTransientState = () => {
    clearPendingTimeouts();
    setErrors({});
    setLoading(false);
    setSuccess(false);
    setSuccessUser(null);
  };

  const validate = () => {
    const nextErrors = {};

    if (!isLogin && !form.name.trim()) {
      nextErrors.name = "Name is required";
    }

    if (!form.email.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) {
      nextErrors.email = "Valid email required";
    }

    if (form.password.length < 6) {
      nextErrors.password = "Minimum 6 characters";
    }

    if (!isLogin && !form.role) {
      nextErrors.role = "Please select a role";
    }

    return nextErrors;
  };

  const submit = () => {
    const nextErrors = validate();
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length) {
      return;
    }

    clearPendingTimeouts();
    setLoading(true);

    submitTimeoutRef.current = window.setTimeout(() => {
      const result = isLogin
        ? signInUser({ email: form.email, password: form.password })
        : registerUser({
            name: form.name,
            email: form.email,
            password: form.password,
            role: form.role,
          });

      if (!result.ok) {
        setLoading(false);
        setErrors({ submit: result.error });
        submitTimeoutRef.current = null;
        return;
      }

      setLoading(false);
      setSuccess(true);
      setSuccessUser(result.user);

      redirectTimeoutRef.current = window.setTimeout(() => {
        onAuthSuccess(result.snapshot, getLandingPageForUser(result.user));
        redirectTimeoutRef.current = null;
      }, 1200);

      submitTimeoutRef.current = null;
    }, 900);
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "100px 24px 60px",
        position: "relative",
      }}
    >
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden", zIndex: 0 }}>
        <ParallaxBlob
          x={10}
          y={10}
          size={500}
          color={mode === "dark" ? "rgba(155,109,255,0.07)" : "rgba(124,58,237,0.05)"}
          speed={0.12}
        />
        <ParallaxBlob
          x={65}
          y={55}
          size={400}
          color={mode === "dark" ? "rgba(79,142,247,0.06)" : "rgba(37,99,235,0.04)"}
          speed={0.1}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              mode === "dark"
                ? "linear-gradient(rgba(255,255,255,0.015) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.015) 1px, transparent 1px)"
                : "linear-gradient(rgba(0,0,0,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.03) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
          }}
        />
      </div>

      <div style={{ width: "100%", maxWidth: 470, position: "relative", zIndex: 1 }}>
        <motion.div
          initial={{ opacity: 0, y: 28, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          style={{
            borderRadius: 24,
            padding: "40px 36px",
            background: mode === "dark" ? "rgba(11,18,32,0.88)" : "rgba(255,255,255,0.92)",
            border: `1px solid ${theme.border}`,
            backdropFilter: "blur(28px) saturate(1.6)",
            boxShadow: theme.shadow,
          }}
        >
          {success ? (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} style={{ textAlign: "center", padding: "16px 0" }}>
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 280, damping: 18, delay: 0.15 }}
                style={{
                  width: 66,
                  height: 66,
                  borderRadius: "50%",
                  margin: "0 auto 20px",
                  background: theme.successLo,
                  border: `2px solid ${theme.success}44`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: theme.success,
                }}
              >
                <Check size={30} />
              </motion.div>
              <h3
                style={{
                  fontFamily: "'Plus Jakarta Sans', sans-serif",
                  fontSize: 22,
                  fontWeight: 800,
                  color: theme.text,
                  marginBottom: 8,
                  letterSpacing: "-0.5px",
                }}
              >
                {isLogin ? "Signed in successfully" : "Account created successfully"}
              </h3>
              <p style={{ color: theme.textSec, fontSize: 14 }}>
                {successUser
                  ? `${successUser.name} is entering the ${ROLE_LABELS[successUser.role]} workflow.`
                  : "Redirecting you now..."}
              </p>
            </motion.div>
          ) : (
            <>
              <div style={{ textAlign: "center", marginBottom: 30 }}>
                <motion.div
                  whileHover={{ rotate: 10 }}
                  style={{
                    width: 50,
                    height: 50,
                    borderRadius: 14,
                    margin: "0 auto 16px",
                    background: theme.grad,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    boxShadow: `0 8px 28px ${theme.accentGlow}`,
                  }}
                >
                  <Sparkles size={22} color="#fff" />
                </motion.div>
                <h2
                  style={{
                    fontFamily: "'Plus Jakarta Sans', sans-serif",
                    fontSize: 24,
                    fontWeight: 800,
                    color: theme.text,
                    letterSpacing: "-0.8px",
                    marginBottom: 6,
                  }}
                >
                  {isLogin ? "Welcome back" : "Create your account"}
                </h2>
                <p style={{ color: theme.textSec, fontSize: 14 }}>
                  {isLogin
                    ? "Sign in to continue with tracked document workflows"
                    : "Choose a role and start building your workflow locally"}
                </p>
              </div>

              <div
                style={{
                  display: "flex",
                  padding: 4,
                  borderRadius: 11,
                  marginBottom: 24,
                  background: mode === "dark" ? "#ffffff08" : "#00000008",
                  border: `1px solid ${theme.border}`,
                }}
              >
                {["Sign In", "Sign Up"].map((label, index) => (
                  <button
                    key={label}
                    disabled={loading}
                    onClick={() => {
                      setIsLogin(index === 0);
                      resetTransientState();
                    }}
                    style={{
                      flex: 1,
                      padding: "9px",
                      borderRadius: 8,
                      border: "none",
                      background:
                        isLogin
                          ? index === 0
                            ? mode === "dark"
                              ? theme.card
                              : "#fff"
                            : "transparent"
                          : index === 1
                            ? mode === "dark"
                              ? theme.card
                              : "#fff"
                            : "transparent",
                      color:
                        isLogin
                          ? index === 0
                            ? theme.text
                            : theme.textMut
                          : index === 1
                            ? theme.text
                            : theme.textMut,
                      fontSize: 13,
                      fontWeight: 700,
                      boxShadow:
                        isLogin
                          ? index === 0
                            ? theme.shadowSm
                            : "none"
                          : index === 1
                            ? theme.shadowSm
                            : "none",
                      cursor: loading ? "default" : "pointer",
                      opacity: loading ? 0.72 : 1,
                      transition: "all 0.2s",
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {!isLogin && (
                  <FormField
                    label="Full Name"
                    icon={<User size={14} />}
                    value={form.name}
                    error={errors.name}
                    onChange={(value) => setForm((currentForm) => ({ ...currentForm, name: value }))}
                    placeholder="Jane Smith"
                    mode={mode}
                  />
                )}

                <FormField
                  label="Email"
                  icon={<Mail size={14} />}
                  value={form.email}
                  error={errors.email}
                  onChange={(value) => setForm((currentForm) => ({ ...currentForm, email: value }))}
                  placeholder="jane@company.com"
                  type="email"
                  mode={mode}
                />

                <FormField
                  label="Password"
                  icon={<Lock size={14} />}
                  value={form.password}
                  error={errors.password}
                  onChange={(value) => setForm((currentForm) => ({ ...currentForm, password: value }))}
                  placeholder="Minimum 6 characters"
                  type="password"
                  mode={mode}
                />

                {!isLogin && (
                  <div>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: theme.textMut,
                        marginBottom: 8,
                        textTransform: "uppercase",
                        letterSpacing: "0.07em",
                      }}
                    >
                      Role
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                      {ROLE_OPTIONS.map((roleOption) => {
                        const active = form.role === roleOption.value;

                        return (
                          <button
                            key={roleOption.value}
                            type="button"
                            onClick={() => setForm((currentForm) => ({ ...currentForm, role: roleOption.value }))}
                            style={{
                              padding: "12px 10px",
                              borderRadius: 10,
                              border: `1px solid ${active ? theme.accent : theme.border}`,
                              background: active ? theme.accentLo : mode === "dark" ? "#ffffff05" : "#f7f9ff",
                              color: active ? theme.accent : theme.textSec,
                              fontSize: 12,
                              fontWeight: 700,
                              minHeight: 54,
                            }}
                          >
                            {roleOption.label}
                          </button>
                        );
                      })}
                    </div>
                    {errors.role && <div style={{ color: theme.danger, fontSize: 12, marginTop: 6 }}>{errors.role}</div>}
                  </div>
                )}

                {errors.submit && (
                  <div
                    style={{
                      borderRadius: 12,
                      padding: "11px 14px",
                      background: theme.dangerLo,
                      border: `1px solid ${theme.danger}44`,
                      color: theme.danger,
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    {errors.submit}
                  </div>
                )}

                <motion.button
                  onClick={submit}
                  whileHover={!loading ? { scale: 1.02, y: -1 } : {}}
                  whileTap={!loading ? { scale: 0.97 } : {}}
                  disabled={loading}
                  style={{
                    padding: "14px",
                    borderRadius: 11,
                    border: "none",
                    marginTop: 4,
                    background: loading ? theme.border : theme.grad,
                    color: loading ? theme.textMut : "#fff",
                    fontSize: 14,
                    fontWeight: 700,
                    cursor: loading ? "default" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    boxShadow: loading ? "none" : `0 6px 24px ${theme.accentGlow}`,
                    transition: "all 0.25s",
                  }}
                >
                  {loading ? (
                    <>
                      <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}>
                        <Loader size={16} />
                      </motion.div>
                      Processing...
                    </>
                  ) : isLogin ? (
                    <>
                      <LogIn size={15} /> Sign In
                    </>
                  ) : (
                    <>
                      <UserPlus size={15} /> Create Account
                    </>
                  )}
                </motion.button>
              </div>

              <div
                style={{
                  marginTop: 22,
                  padding: "16px 16px 14px",
                  borderRadius: 16,
                  background: mode === "dark" ? "#ffffff05" : "#f7f9ff",
                  border: `1px solid ${theme.border}`,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 800, color: theme.text, marginBottom: 10 }}>
                  Demo accounts for local testing
                </div>
                <div style={{ display: "grid", gap: 8 }}>
                  {DEMO_ACCOUNTS.map((account) => (
                    <div key={account.email} style={{ fontSize: 12, color: theme.textSec }}>
                      <span style={{ color: theme.text, fontWeight: 700 }}>{account.role}</span> · {account.email} ·{" "}
                      <span style={{ color: theme.accent, fontWeight: 700 }}>{account.password}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          style={{ marginTop: 20, display: "flex", justifyContent: "center", gap: 24 }}
        >
          {["End-to-end encrypted", "Role-aware workflows", "Local tracking enabled"].map((tag) => (
            <div key={tag} style={{ display: "flex", alignItems: "center", gap: 5, color: theme.textMut, fontSize: 11 }}>
              <Shield size={10} color={theme.teal} /> {tag}
            </div>
          ))}
        </motion.div>
      </div>
    </div>
  );
}
