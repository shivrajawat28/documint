import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle } from "lucide-react";
import { getTheme } from "../theme";

export default function FormField({
  label,
  icon,
  value,
  error,
  onChange,
  placeholder,
  type = "text",
  mode,
}) {
  const theme = getTheme(mode);
  const [focused, setFocused] = useState(false);

  return (
    <div>
      <label
        style={{
          display: "block",
          fontSize: 11,
          fontWeight: 700,
          color: theme.textMut,
          marginBottom: 6,
          textTransform: "uppercase",
          letterSpacing: "0.07em",
        }}
      >
        {label}
      </label>
      <motion.div
        animate={{
          borderColor: error ? `${theme.danger}88` : focused ? `${theme.accent}88` : theme.border,
        }}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "11px 14px",
          borderRadius: 10,
          background: mode === "dark" ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)",
          border: `1px solid ${theme.border}`,
        }}
      >
        <span
          style={{
            color: error ? theme.danger : focused ? theme.accent : theme.textMut,
            flexShrink: 0,
            transition: "color 0.2s",
          }}
        >
          {icon}
        </span>
        <input
          type={type}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{
            flex: 1,
            background: "none",
            border: "none",
            color: theme.text,
            fontSize: 14,
            outline: "none",
          }}
        />
        {error && <AlertCircle size={14} color={theme.danger} />}
      </motion.div>
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -5, height: 0 }}
            animate={{ opacity: 1, y: 0, height: "auto" }}
            exit={{ opacity: 0, y: -5, height: 0 }}
            style={{ fontSize: 12, color: theme.danger, marginTop: 5 }}
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
