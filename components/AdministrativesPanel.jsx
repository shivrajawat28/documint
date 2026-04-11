import { useState } from "react";
import { updateUserDetails } from "../lib/localDb";

export default function AdministrativesPanel({ theme, users = [], onUserUpdated }) {
  const [updatingId, setUpdatingId] = useState(null);
  const [message, setMessage] = useState(null);

  const handleRoleChange = async (userId, newRole) => {
    setUpdatingId(userId);
    const result = await updateUserDetails({ userId, role: newRole });
    setUpdatingId(null);
    if (result.ok) {
      setMessage({ type: "success", text: "User role updated successfully." });
      onUserUpdated?.(result.snapshot);
    } else {
      setMessage({ type: "error", text: result.error });
    }
  };

  const handleDepartmentChange = async (userId, newDepartment) => {
    setUpdatingId(userId);
    const result = await updateUserDetails({ userId, department: newDepartment });
    setUpdatingId(null);
    if (result.ok) {
      setMessage({ type: "success", text: "Department assigned successfully." });
      onUserUpdated?.(result.snapshot);
    } else {
      setMessage({ type: "error", text: result.error });
    }
  };

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div
        style={{
          borderRadius: 18,
          padding: "22px 22px",
          background: theme.card,
          border: `1px solid ${theme.border}`,
          display: "grid",
          gap: 16,
        }}
      >
        <div>
          <div style={{ fontSize: 20, fontWeight: 800, color: theme.text }}>User Management Panel</div>
          <div style={{ color: theme.textSec, fontSize: 13, marginTop: 4 }}>
            Manage registered users, assign them to administrative roles, and allocate departments.
          </div>
        </div>

        {message && (
          <div
            style={{
              padding: "10px 14px",
              borderRadius: 12,
              background: message.type === "success" ? theme.successLo : theme.dangerLo,
              border: `1px solid ${message.type === "success" ? theme.success : theme.danger}44`,
              color: message.type === "success" ? theme.success : theme.danger,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            {message.text}
          </div>
        )}

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 600 }}>
            <thead>
              <tr style={{ borderBottom: `1px solid ${theme.border}`, textAlign: "left" }}>
                <th style={{ padding: "12px 8px", color: theme.textMut, fontSize: 12, fontWeight: 700 }}>USER</th>
                <th style={{ padding: "12px 8px", color: theme.textMut, fontSize: 12, fontWeight: 700 }}>ROLE</th>
                <th style={{ padding: "12px 8px", color: theme.textMut, fontSize: 12, fontWeight: 700 }}>DEPARTMENT</th>
                <th style={{ padding: "12px 8px", color: theme.textMut, fontSize: 12, fontWeight: 700 }}>CREATED</th>
              </tr>
            </thead>
            <tbody>
              {users.map(user => (
                <tr key={user.id} style={{ borderBottom: `1px solid ${theme.border}` }}>
                  <td style={{ padding: "12px 8px" }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: theme.text }}>{user.name}</div>
                    <div style={{ fontSize: 12, color: theme.textSec }}>{user.email}</div>
                  </td>
                  <td style={{ padding: "12px 8px" }}>
                    <select
                      value={user.role}
                      disabled={updatingId === user.id}
                      onChange={(e) => handleRoleChange(user.id, e.target.value)}
                      style={{
                        padding: "8px 12px",
                        borderRadius: 8,
                        border: `1px solid ${theme.border}`,
                        background: theme.bgAlt,
                        color: theme.text,
                        fontSize: 13,
                        outline: "none"
                      }}
                    >
                      <option value="user">Founder/User</option>
                      <option value="mentor">Mentor</option>
                      <option value="administrative">Administrative</option>
                      <option value="administrator">Admin</option>
                    </select>
                  </td>
                  <td style={{ padding: "12px 8px" }}>
                    <select
                      value={user.department || ""}
                      disabled={updatingId === user.id || user.role !== "administrative"}
                      onChange={(e) => handleDepartmentChange(user.id, e.target.value)}
                      style={{
                        padding: "8px 12px",
                        borderRadius: 8,
                        border: `1px solid ${theme.border}`,
                        background: user.role === "administrative" ? theme.bgAlt : "transparent",
                        color: user.role === "administrative" ? theme.text : theme.textMut,
                        fontSize: 13,
                        outline: "none",
                        opacity: user.role === "administrative" ? 1 : 0.5
                      }}
                    >
                      <option value="">None</option>
                      <option value="HR">HR</option>
                      <option value="Finance">Finance</option>
                      <option value="Legal">Legal</option>
                      <option value="Operations">Operations</option>
                    </select>
                  </td>
                  <td style={{ padding: "12px 8px", fontSize: 13, color: theme.textSec }}>
                    {new Date(user.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ padding: "20px", textAlign: "center", color: theme.textSec }}>
                    No users found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
