import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Bot, CheckCircle2, Loader, SendHorizonal, Sparkles } from "lucide-react";
import { requestAiChat } from "../lib/localDb";

function MessageBubble({ theme, message }) {
  const isUser = message.type === "user";
  const isError = message.type === "error";
  const background = isUser ? theme.grad : isError ? theme.dangerLo : theme.bgAlt;
  const borderColor = isUser ? "transparent" : isError ? `${theme.danger}44` : theme.border;
  const color = isUser ? "#fff" : isError ? theme.danger : theme.text;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        alignSelf: isUser ? "flex-end" : "flex-start",
        maxWidth: "90%",
        padding: "12px 14px",
        borderRadius: 16,
        borderBottomLeftRadius: isUser ? 16 : 5,
        borderBottomRightRadius: isUser ? 5 : 16,
        background,
        border: `1px solid ${borderColor}`,
        color,
        fontSize: 13,
        lineHeight: 1.6,
        boxShadow: `0 6px 18px ${isUser ? "rgba(79,142,247,0.18)" : "rgba(15,23,42,0.06)"}`,
      }}
    >
      {message.content}
    </motion.div>
  );
}

export default function AiChatPanel({
  theme,
  docId,
  documentType,
  sectorKey,
  extractedData,
  validationIssues,
  onFixWithAi,
  isFixing = false,
  fixApplied = false,
  fixChanges = [],
}) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");

  const issueCount = validationIssues?.filter(Boolean).length || 0;
  const initialPayload = useMemo(
    () => ({
      doc_id: docId,
      extracted_data: extractedData || {},
      validation_errors: validationIssues || [],
      document_type: documentType || null,
      sector_key: sectorKey || null,
    }),
    [docId, documentType, extractedData, sectorKey, validationIssues],
  );

  useEffect(() => {
    let active = true;

    const fetchMessages = async () => {
      setLoading(true);
      const response = await requestAiChat(initialPayload);
      if (!active) {
        return;
      }

      if (response.ok) {
        setMessages((response.messages || []).map((content) => ({ type: "bot", content })));
      } else {
        setMessages([{ type: "error", content: response.error || "Failed to load AI suggestions." }]);
      }
      setLoading(false);
    };

    fetchMessages();
    return () => {
      active = false;
    };
  }, [initialPayload]);

  const sendMessage = async () => {
    const nextQuery = draft.trim();
    if (!nextQuery || sending) {
      return;
    }

    setDraft("");
    setSending(true);
    setMessages((currentMessages) => [...currentMessages, { type: "user", content: nextQuery }]);

    const response = await requestAiChat({
      ...initialPayload,
      user_query: nextQuery,
    });

    if (response.ok) {
      setMessages((currentMessages) => [
        ...currentMessages,
        ...(response.messages || []).map((content) => ({ type: "bot", content })),
      ]);
    } else {
      setMessages((currentMessages) => [
        ...currentMessages,
        { type: "error", content: response.error || "I couldn't answer that just now." },
      ]);
    }

    setSending(false);
  };

  return (
    <div
      style={{
        borderRadius: 22,
        background: theme.card,
        border: `1px solid ${theme.border}`,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        minHeight: 540,
        boxShadow: theme.shadowSm,
      }}
    >
      <div
        style={{
          padding: "18px 20px",
          borderBottom: `1px solid ${theme.border}`,
          background: theme.gradSoft,
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        <div
          style={{
            background: theme.grad,
            color: "#fff",
            padding: 9,
            borderRadius: 12,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Bot size={18} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 800, color: theme.text, fontSize: 15 }}>DocuMint Assistant</div>
          <div style={{ fontSize: 12, color: theme.textSec }}>
            {issueCount > 0 ? `${issueCount} validation issue${issueCount === 1 ? "" : "s"} detected` : "Live document guidance"}
          </div>
        </div>
        <div
          style={{
            padding: "6px 10px",
            borderRadius: 999,
            background: issueCount > 0 ? theme.dangerLo : theme.successLo,
            color: issueCount > 0 ? theme.danger : theme.success,
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: "0.04em",
          }}
        >
          {issueCount > 0 ? "ACTION NEEDED" : "READY"}
        </div>
      </div>

      <div
        style={{
          flex: 1,
          padding: "18px 18px 10px",
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: 12,
          background: theme.card,
        }}
      >
        {loading ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10, color: theme.textMut, fontSize: 13, fontWeight: 600 }}>
            <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}>
              <Loader size={16} />
            </motion.div>
            Reviewing extracted data and retrieval context...
          </div>
        ) : (
          messages.map((message, index) => (
            <MessageBubble key={`${message.type}-${index}-${message.content}`} theme={theme} message={message} />
          ))
        )}

        {fixApplied && fixChanges.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              alignSelf: "flex-start",
              maxWidth: "92%",
              padding: "13px 14px",
              borderRadius: 16,
              borderBottomLeftRadius: 5,
              background: theme.successLo,
              border: `1px solid ${theme.success}44`,
              color: theme.text,
              fontSize: 13,
              lineHeight: 1.6,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, color: theme.success, fontWeight: 700, marginBottom: 6 }}>
              <CheckCircle2 size={15} />
              AI fixes applied
            </div>
            {fixChanges.map((change) => (
              <div key={change}>{change}</div>
            ))}
          </motion.div>
        )}
      </div>

      <div style={{ padding: 16, borderTop: `1px solid ${theme.border}`, background: theme.bgAlt, display: "grid", gap: 10 }}>
        <motion.button
          disabled={loading || isFixing || issueCount === 0}
          whileHover={loading || isFixing || issueCount === 0 ? {} : { scale: 1.01 }}
          whileTap={loading || isFixing || issueCount === 0 ? {} : { scale: 0.99 }}
          onClick={onFixWithAi}
          style={{
            width: "100%",
            padding: "12px 14px",
            borderRadius: 12,
            background: loading || isFixing || issueCount === 0 ? theme.border : theme.grad,
            color: loading || isFixing || issueCount === 0 ? theme.textMut : "#fff",
            border: "none",
            fontSize: 14,
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            cursor: loading || isFixing || issueCount === 0 ? "not-allowed" : "pointer",
          }}
        >
          {isFixing ? (
            <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}>
              <Loader size={16} />
            </motion.div>
          ) : (
            <Sparkles size={16} />
          )}
          {isFixing ? "Fixing..." : "Fix with AI"}
        </motion.button>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr auto",
            gap: 10,
            alignItems: "center",
            padding: "10px 12px",
            borderRadius: 12,
            border: `1px solid ${theme.border}`,
            background: theme.card,
          }}
        >
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Ask about extracted values or missing fields"
            style={{
              border: "none",
              outline: "none",
              background: "transparent",
              color: theme.text,
              fontSize: 13,
            }}
          />
          <button
            onClick={sendMessage}
            disabled={sending || !draft.trim()}
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              border: "none",
              background: sending || !draft.trim() ? theme.border : theme.accent,
              color: sending || !draft.trim() ? theme.textMut : "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: sending || !draft.trim() ? "not-allowed" : "pointer",
            }}
          >
            {sending ? (
              <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}>
                <Loader size={15} />
              </motion.div>
            ) : (
              <SendHorizonal size={15} />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
