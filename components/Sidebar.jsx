import { motion } from "framer-motion";
import { Layers, Users, Building, CheckCircle, LayoutDashboard, ShieldCheck, UserCircle2 } from "lucide-react";
import { isAdminLikeRole } from "../lib/localDb";

export default function Sidebar({ theme, activeTab, setActiveTab, userRole }) {
  const tabs = [
    { id: "overview", label: "Overview", icon: <LayoutDashboard size={18} /> },
    { id: "approvals", label: "Approvals", icon: <ShieldCheck size={18} /> },
    { id: "templates", label: "Templates", icon: <Layers size={18} /> },
    { id: "mentor", label: "Mentor", icon: <CheckCircle size={18} /> },
    { id: "account", label: "Account", icon: <UserCircle2 size={18} /> },
  ];

  if (userRole === "administrator") {
    tabs.splice(4, 0, { id: "administratives", label: "Users", icon: <Building size={18} /> });
  }

  if (!isAdminLikeRole(userRole)) {
    return null;
  }

  return (
    <div
      style={{
        width: 260,
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        gap: 8,
        padding: "0 16px 24px 0",
      }}
    >
      <div style={{ fontSize: 13, fontWeight: 800, color: theme.textMut, letterSpacing: "0.1em", marginBottom: 12, paddingLeft: 16 }}>
        ADMINISTRATIVE
      </div>
      
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <motion.button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "12px 16px",
              borderRadius: 14,
              border: "none",
              background: isActive ? theme.accentLo : "transparent",
              color: isActive ? theme.accent : theme.textSec,
              fontWeight: isActive ? 700 : 600,
              fontSize: 14,
              textAlign: "left",
              cursor: "pointer",
            }}
          >
            {tab.icon}
            {tab.label}
          </motion.button>
        );
      })}
    </div>
  );
}
