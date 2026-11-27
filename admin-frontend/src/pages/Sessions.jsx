import React, { useCallback, useEffect, useState } from "react";
import {
  MdDevices,
  MdLogout,
  MdRefresh,
  MdSecurity,
} from "react-icons/md";
import toast from "react-hot-toast";
import api from "../api/axios";
import { getCurrentAdminUser, hasPermission, ROLE_LABELS } from "../utils/rbac";
import "../styles/AdminExtras.css";

const Sessions = () => {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [includeRevoked, setIncludeRevoked] = useState(false);

  const currentAdmin = getCurrentAdminUser();
  const canRevoke = hasPermission(currentAdmin, "sessions", "revoke");

  const fetchSessions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/sessions", {
        params: { includeRevoked },
      });
      setSessions(res.data?.sessions || []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load sessions");
    } finally {
      setLoading(false);
    }
  }, [includeRevoked]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const handleRevokeSession = async (session) => {
    const label = session.user?.email || session.deviceLabel || "this session";
    if (!window.confirm(`Force logout ${label}?`)) return;
    try {
      const res = await api.post(`/sessions/${session._id}/revoke`, {
        reason: "Forced logout by administrator",
      });
      toast.success(res.data?.message || "Session revoked");
      await fetchSessions();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to revoke session");
    }
  };

  const handleRevokeAllForUser = async (user) => {
    if (!user?._id) return;
    if (!window.confirm(`Force logout ALL active sessions for ${user.email || user.name}?`)) {
      return;
    }
    try {
      const res = await api.post(`/sessions/user/${user._id}/revoke-all`, {
        reason: "All sessions terminated by administrator",
      });
      toast.success(res.data?.message || "All sessions terminated");
      await fetchSessions();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to revoke sessions");
    }
  };

  return (
    <div className="admin-extras-page">
      <div className="extras-header">
        <div>
          <h1 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <MdDevices style={{ color: "#3548c4" }} />
            Active Sessions &amp; Forced Logout
          </h1>
          <p>
            Track active admin/staff sessions across devices and immediately revoke access when needed
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13.5, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={includeRevoked}
              onChange={(e) => setIncludeRevoked(e.target.checked)}
            />
            Show revoked sessions
          </label>
          <button
            type="button"
            className="extras-btn-secondary"
            onClick={fetchSessions}
          >
            <MdRefresh /> Refresh
          </button>
        </div>
      </div>

      <div className="extras-card">
        <div style={{ overflowX: "auto" }}>
          {loading ? (
            <p style={{ padding: 24, textAlign: "center", color: "#64748b" }}>
              Loading active sessions...
            </p>
          ) : sessions.length === 0 ? (
            <p style={{ padding: 24, textAlign: "center", color: "#64748b" }}>
              No sessions found.
            </p>
          ) : (
            <table className="extras-table" style={{ fontSize: 13 }}>
              <thead>
                <tr>
                  <th>Staff Member</th>
                  <th>Device / Browser</th>
                  <th>IP Address</th>
                  <th>Last Active</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s._id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {s.user?.name || "Unknown"}{" "}
                        {s.isCurrent && (
                          <span className="extras-badge green" style={{ fontSize: 10.5, marginLeft: 4 }}>
                            Current
                          </span>
                        )}
                      </div>
                      <small style={{ color: "#64748b" }}>
                        {s.user?.email || "—"} • {ROLE_LABELS[s.user?.role] || s.user?.role || "—"}
                      </small>
                    </td>
                    <td>{s.deviceLabel || "Web Browser"}</td>
                    <td style={{ fontFamily: "monospace" }}>{s.ipAddress || "—"}</td>
                    <td style={{ whiteSpace: "nowrap", color: "#475569" }}>
                      {new Date(s.lastActiveAt).toLocaleString()}
                    </td>
                    <td>
                      {s.isActive ? (
                        <span className="extras-badge green">Active</span>
                      ) : (
                        <div>
                          <span className="extras-badge red">Revoked</span>
                          {s.revokeReason && (
                            <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>
                              {s.revokeReason}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td>
                      {s.isActive && canRevoke ? (
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="extras-btn-secondary"
                            style={{ color: "#dc2626" }}
                            onClick={() => handleRevokeSession(s)}
                          >
                            <MdLogout /> Force Logout
                          </button>
                          {s.user?._id && (
                            <button
                              type="button"
                              className="extras-btn-secondary"
                              onClick={() => handleRevokeAllForUser(s.user)}
                              title="Revoke all sessions for this user"
                            >
                              <MdSecurity /> Revoke All
                            </button>
                          )}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

export default Sessions;
