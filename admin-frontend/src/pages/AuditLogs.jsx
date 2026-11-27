import React, { useCallback, useEffect, useState } from "react";
import { MdHistory, MdRefresh, MdSearch } from "react-icons/md";
import toast from "react-hot-toast";
import api from "../api/axios";
import "../styles/AdminExtras.css";

const AuditLogs = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/audit-logs", {
        params: {
          page,
          limit: 25,
          module: moduleFilter,
          search: search.trim() || undefined,
        },
      });
      setLogs(res.data?.logs || []);
      setTotalPages(res.data?.pagination?.totalPages || 1);
      setTotal(res.data?.pagination?.total || 0);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load audit logs");
    } finally {
      setLoading(false);
    }
  }, [page, moduleFilter, search]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <div className="admin-extras-page">
      <div className="extras-header">
        <div>
          <h1 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <MdHistory style={{ color: "#3548c4" }} />
            Audit Logs
          </h1>
          <p>
            Immutable trail of staff actions, permission changes, refunds, security events, and IP addresses ({total} total)
          </p>
        </div>
        <button
          type="button"
          className="extras-btn-secondary"
          onClick={fetchLogs}
        >
          <MdRefresh /> Refresh
        </button>
      </div>

      <div className="extras-card">
        <div
          style={{
            display: "flex",
            gap: 12,
            flexWrap: "wrap",
            alignItems: "center",
            marginBottom: 16,
          }}
        >
          <div style={{ position: "relative", flex: "1 1 260px" }}>
            <MdSearch
              style={{
                position: "absolute",
                left: 12,
                top: "50%",
                transform: "translateY(-50%)",
                color: "#94a3b8",
              }}
            />
            <input
              type="text"
              className="extras-input"
              style={{ paddingLeft: 36 }}
              placeholder="Search actor, action, target, or IP address..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
            />
          </div>
          <select
            className="extras-select"
            style={{ width: 200 }}
            value={moduleFilter}
            onChange={(e) => {
              setPage(1);
              setModuleFilter(e.target.value);
            }}
          >
            <option value="all">All Modules</option>
            <option value="users">Users & Roles</option>
            <option value="orders">Orders & Refunds</option>
            <option value="security">Security & 2FA</option>
            <option value="sessions">Sessions</option>
          </select>
        </div>

        <div style={{ overflowX: "auto" }}>
          {loading ? (
            <p style={{ padding: 24, textAlign: "center", color: "#64748b" }}>
              Loading audit logs...
            </p>
          ) : logs.length === 0 ? (
            <p style={{ padding: 24, textAlign: "center", color: "#64748b" }}>
              No audit log entries match the current filters.
            </p>
          ) : (
            <table className="extras-table" style={{ fontSize: 13 }}>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Module</th>
                  <th>Target</th>
                  <th>Changes</th>
                  <th>IP Address</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log._id}>
                    <td style={{ whiteSpace: "nowrap", color: "#475569" }}>
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {log.actorName || "System"}
                      </div>
                      <small style={{ color: "#64748b" }}>
                        {log.actorEmail || "—"} {log.actorRole ? `(${log.actorRole})` : ""}
                      </small>
                    </td>
                    <td>
                      <span className="extras-badge green" style={{ fontFamily: "monospace", fontSize: 11.5 }}>
                        {log.action}
                      </span>
                    </td>
                    <td style={{ textTransform: "capitalize" }}>{log.module}</td>
                    <td>
                      <div>{log.targetLabel || "—"}</div>
                      {log.targetId && (
                        <small style={{ color: "#94a3b8", fontFamily: "monospace" }}>
                          {log.targetId}
                        </small>
                      )}
                    </td>
                    <td style={{ maxWidth: 280 }}>
                      {log.changes ? (
                        <pre
                          style={{
                            margin: 0,
                            fontSize: 11,
                            background: "#f8fafc",
                            padding: "6px 8px",
                            borderRadius: 6,
                            maxHeight: 90,
                            overflow: "auto",
                          }}
                        >
                          {JSON.stringify(log.changes, null, 2)}
                        </pre>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td style={{ fontFamily: "monospace", color: "#334155" }}>
                      {log.ipAddress || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {totalPages > 1 && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16 }}>
            <span style={{ fontSize: 13, color: "#64748b" }}>
              Page {page} of {totalPages}
            </span>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="extras-btn-secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="extras-btn-secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AuditLogs;
