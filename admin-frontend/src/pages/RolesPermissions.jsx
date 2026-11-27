import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  MdAdd,
  MdAdminPanelSettings,
  MdBlock,
  MdCheck,
  MdCheckCircle,
  MdClose,
  MdContentCopy,
  MdDeleteOutline,
  MdEdit,
  MdMailOutline,
  MdRefresh,
  MdRestore,
  MdSearch,
  MdSend,
} from "react-icons/md";
import toast from "react-hot-toast";
import api from "../api/axios";
import {
  ADMIN_STAFF_ROLES,
  PERMISSION_CATALOG,
  ROLE_LABELS,
  ROLE_PRESETS,
  resolveEffectivePermissions,
} from "../utils/rbac";
import "../styles/AdminExtras.css";

const ROLE_BADGE_COLORS = {
  admin: { bg: "#ede9fe", color: "#5b21b6" },
  manager: { bg: "#dbeafe", color: "#1d4ed8" },
  support: { bg: "#dcfce7", color: "#15803d" },
  fulfillment: { bg: "#fef3c7", color: "#b45309" },
  finance: { bg: "#fce7f3", color: "#be185d" },
  user: { bg: "#f1f5f9", color: "#475569" },
};

const RolesPermissions = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("staff");

  // Edit Role & Permissions Modal
  const [editTarget, setEditTarget] = useState(null);
  const [editRole, setEditRole] = useState("user");
  const [editPermissions, setEditPermissions] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);

  // Create Staff Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newStaff, setNewStaff] = useState({
    name: "",
    email: "",
    password: "",
    role: "manager",
    designation: "",
  });
  const [newStaffPerms, setNewStaffPerms] = useState(ROLE_PRESETS.manager);
  const [creatingStaff, setCreatingStaff] = useState(false);

  // Invite Staff Modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    name: "",
    email: "",
    role: "support",
    designation: "",
  });
  const [invitePerms, setInvitePerms] = useState(ROLE_PRESETS.support);
  const [inviting, setInviting] = useState(false);
  const [lastInviteUrl, setLastInviteUrl] = useState("");

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/auth/admin/users");
      setUsers(res.data?.users || []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const roleCounts = useMemo(() => {
    const counts = { admin: 0, manager: 0, support: 0, fulfillment: 0, finance: 0 };
    users.forEach((u) => {
      if (counts[u.role] !== undefined) counts[u.role] += 1;
    });
    return counts;
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter === "staff" && !ADMIN_STAFF_ROLES.includes(u.role)) {
        return false;
      }
      if (
        roleFilter !== "all" &&
        roleFilter !== "staff" &&
        u.role !== roleFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        (u.name || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        (u.phone || "").toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter]);

  const openEditModal = (user) => {
    setEditTarget(user);
    setEditRole(user.role || "user");
    setEditPermissions(resolveEffectivePermissions(user));
  };

  const handleEditRoleSelect = (newRole) => {
    setEditRole(newRole);
    setEditPermissions(
      newRole === "user" ? {} : JSON.parse(JSON.stringify(ROLE_PRESETS[newRole] || {}))
    );
  };

  const togglePermAction = (setter, moduleName, action) => {
    setter((prev) => {
      const currentActions = Array.isArray(prev[moduleName])
        ? prev[moduleName]
        : [];
      const exists = currentActions.includes(action);
      const nextActions = exists
        ? currentActions.filter((a) => a !== action)
        : [...currentActions, action];
      const next = { ...prev };
      if (nextActions.length === 0) {
        delete next[moduleName];
      } else {
        next[moduleName] = nextActions;
      }
      return next;
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    try {
      setSavingEdit(true);
      const payload = {
        role: editRole,
        permissions:
          editRole === "admin" || editRole === "user" ? null : editPermissions,
      };
      const res = await api.put(
        `/auth/admin/users/${editTarget._id}/role`,
        payload
      );
      toast.success(res.data?.message || "Permissions updated");
      setEditTarget(null);
      await fetchUsers();
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Failed to update role & permissions"
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    if (!newStaff.name.trim() || !newStaff.email.trim() || !newStaff.password) {
      toast.error("Name, email, and password are required");
      return;
    }
    try {
      setCreatingStaff(true);
      const res = await api.post("/auth/admin/staff", {
        ...newStaff,
        permissions: newStaff.role === "admin" ? null : newStaffPerms,
      });
      toast.success(res.data?.message || "Staff account created");
      setCreateOpen(false);
      setNewStaff({
        name: "",
        email: "",
        password: "",
        role: "manager",
        designation: "",
      });
      setNewStaffPerms(ROLE_PRESETS.manager);
      await fetchUsers();
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Failed to create staff account"
      );
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleInviteStaff = async (e) => {
    e.preventDefault();
    if (!inviteForm.name.trim() || !inviteForm.email.trim()) {
      toast.error("Name and email are required");
      return;
    }
    try {
      setInviting(true);
      const res = await api.post("/auth/admin/staff/invite", {
        ...inviteForm,
        permissions: inviteForm.role === "admin" ? null : invitePerms,
      });
      toast.success(res.data?.message || "Invitation sent");
      setLastInviteUrl(res.data?.inviteUrl || "");
      setInviteForm({
        name: "",
        email: "",
        role: "support",
        designation: "",
      });
      setInvitePerms(ROLE_PRESETS.support);
      await fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send invitation");
    } finally {
      setInviting(false);
    }
  };

  const handleResendInvite = async (user) => {
    try {
      const res = await api.post(`/auth/admin/users/${user._id}/resend-invite`);
      toast.success(res.data?.message || "Invitation resent");
      if (res.data?.inviteUrl) {
        await navigator.clipboard?.writeText(res.data.inviteUrl).catch(() => {});
        toast("Invite link copied to clipboard", { icon: "🔗" });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to resend invitation");
    }
  };

  const handleToggleSuspend = async (user) => {
    const nextStatus = user.accountStatus === "suspended" ? "active" : "suspended";
    let reason = "";
    if (nextStatus === "suspended") {
      reason = window.prompt(`Reason for suspending ${user.name} (optional):`, "") || "";
    }
    try {
      const res = await api.patch(`/auth/admin/users/${user._id}/status`, {
        status: nextStatus,
        reason,
      });
      toast.success(res.data?.message || "Account status updated");
      await fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update account status");
    }
  };

  const handleRemoveStaff = async (user) => {
    const isInvited = user.accountStatus === "invited";
    const confirmed = window.confirm(
      isInvited
        ? `Revoke and delete pending invitation for ${user.email}?`
        : `Remove staff access for ${user.name}? They will be demoted to Customer.`
    );
    if (!confirmed) return;
    try {
      const res = await api.delete(`/auth/admin/users/${user._id}/staff`);
      toast.success(res.data?.message || "Staff access removed");
      await fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to remove staff access");
    }
  };

  const renderPermissionMatrix = (permsMap, setter, disabled = false) => (
    <div
      style={{
        border: "1px solid #e2e8f0",
        borderRadius: 10,
        overflow: "hidden",
        marginTop: 10,
      }}
    >
      <table className="extras-table" style={{ fontSize: 13 }}>
        <thead>
          <tr>
            <th>Module</th>
            <th>Allowed Actions</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(PERMISSION_CATALOG).map(([modKey, cfg]) => {
            const granted = Array.isArray(permsMap[modKey])
              ? permsMap[modKey]
              : [];
            return (
              <tr key={modKey}>
                <td style={{ fontWeight: 600, width: 170 }}>{cfg.label}</td>
                <td>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                    {cfg.actions.map((act) => {
                      const checked = granted.includes(act);
                      return (
                        <label
                          key={act}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            cursor: disabled ? "not-allowed" : "pointer",
                            background: checked ? "#eff6ff" : "#f8fafc",
                            border: `1px solid ${
                              checked ? "#93c5fd" : "#e2e8f0"
                            }`,
                            padding: "4px 9px",
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 600,
                            color: checked ? "#1d4ed8" : "#475569",
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={disabled}
                            onChange={() =>
                              togglePermAction(setter, modKey, act)
                            }
                          />
                          {act}
                        </label>
                      );
                    })}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="admin-extras-page">
      <div className="extras-header">
        <div>
          <h1 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <MdAdminPanelSettings style={{ color: "#3548c4" }} />
            Roles & Permissions
          </h1>
          <p>
            Manage staff roles (Admin, Manager, Support, Fulfillment, Finance)
            and granular module/action permissions
          </p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button
            type="button"
            className="extras-btn-secondary"
            onClick={fetchUsers}
          >
            <MdRefresh /> Refresh
          </button>
          <button
            type="button"
            className="extras-btn-secondary"
            onClick={() => {
              setLastInviteUrl("");
              setInviteOpen(true);
            }}
          >
            <MdMailOutline /> Invite Member
          </button>
          <button
            type="button"
            className="extras-btn-primary"
            onClick={() => setCreateOpen(true)}
          >
            <MdAdd /> Add Staff Member
          </button>
        </div>
      </div>

      {/* ROLE SUMMARY CARDS */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
          gap: 12,
          marginBottom: 20,
        }}
      >
        {ADMIN_STAFF_ROLES.map((roleKey) => {
          const style = ROLE_BADGE_COLORS[roleKey] || ROLE_BADGE_COLORS.user;
          const moduleCount = Object.keys(ROLE_PRESETS[roleKey] || {}).length;
          return (
            <div
              key={roleKey}
              className="extras-card"
              style={{
                padding: 16,
                marginBottom: 0,
                cursor: "pointer",
                borderColor: roleFilter === roleKey ? "#3548c4" : "#e2e8f0",
              }}
              onClick={() =>
                setRoleFilter(roleFilter === roleKey ? "staff" : roleKey)
              }
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span
                  style={{
                    background: style.bg,
                    color: style.color,
                    padding: "3px 10px",
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {ROLE_LABELS[roleKey]}
                </span>
                <strong style={{ fontSize: 20, color: "#0f172a" }}>
                  {roleCounts[roleKey] || 0}
                </strong>
              </div>
              <small
                style={{ display: "block", marginTop: 8, color: "#64748b" }}
              >
                {moduleCount} default modules
              </small>
            </div>
          );
        })}
      </div>

      {/* FILTER BAR */}
      <div className="extras-toolbar">
        <div className="extras-search-wrap">
          <MdSearch className="extras-search-icon" size={18} />
          <input
            type="text"
            className="extras-search-input"
            placeholder="Search by name, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              className="extras-search-clear"
              onClick={() => setSearch("")}
            >
              <MdClose size={16} />
            </button>
          )}
        </div>

        <select
          className="extras-select"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="staff">All Staff Roles</option>
          <option value="all">All Accounts (incl. Customers)</option>
          {ADMIN_STAFF_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
          <option value="user">Customers</option>
        </select>
      </div>

      {/* USERS & ROLES TABLE */}
      <div className="extras-card">
        <div className="extras-table-wrap">
          {loading ? (
            <div className="extras-empty">Loading accounts...</div>
          ) : filteredUsers.length === 0 ? (
            <div className="extras-empty">No matching accounts found.</div>
          ) : (
            <table className="extras-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Contact</th>
                  <th>Role</th>
                  <th>Permissions Scope</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => {
                  const badge =
                    ROLE_BADGE_COLORS[u.role] || ROLE_BADGE_COLORS.user;
                  const effective = resolveEffectivePermissions(u);
                  const modKeys = Object.keys(effective);
                  const isCustom =
                    u.permissions &&
                    typeof u.permissions === "object" &&
                    Object.keys(u.permissions).length > 0 &&
                    u.role !== "admin";

                  return (
                    <tr key={u._id}>
                      <td>
                        <strong>{u.name}</strong>
                        {u.designation && (
                          <div style={{ fontSize: 12, color: "#64748b" }}>
                            {u.designation}
                          </div>
                        )}
                      </td>
                      <td>
                        <div>{u.email || "—"}</div>
                        {u.phone && (
                          <small style={{ color: "#64748b" }}>{u.phone}</small>
                        )}
                      </td>
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
                          <span
                            style={{
                              background: badge.bg,
                              color: badge.color,
                              padding: "4px 10px",
                              borderRadius: 999,
                              fontSize: 12,
                              fontWeight: 700,
                            }}
                          >
                            {ROLE_LABELS[u.role] || u.role}
                          </span>
                          {u.accountStatus === "invited" && (
                            <span className="extras-badge amber" style={{ fontSize: 11 }}>
                              Invited (Pending)
                            </span>
                          )}
                          {u.accountStatus === "suspended" && (
                            <span className="extras-badge red" style={{ fontSize: 11 }}>
                              Suspended
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        {u.role === "admin" ? (
                          <span className="extras-badge green">
                            Full Access (All Modules)
                          </span>
                        ) : u.role === "user" ? (
                          <span className="extras-badge gray">
                            Storefront Customer Only
                          </span>
                        ) : (
                          <div>
                            <span
                              className={`extras-badge ${
                                isCustom ? "amber" : "green"
                              }`}
                            >
                              {isCustom ? "Custom Overrides" : "Role Preset"} •{" "}
                              {modKeys.length} modules
                            </span>
                            <div
                              style={{
                                fontSize: 11.5,
                                color: "#64748b",
                                marginTop: 4,
                              }}
                            >
                              {modKeys
                                .slice(0, 4)
                                .map((m) => PERMISSION_CATALOG[m]?.label || m)
                                .join(", ")}
                              {modKeys.length > 4
                                ? ` +${modKeys.length - 4} more`
                                : ""}
                            </div>
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="extras-btn-secondary"
                            onClick={() => openEditModal(u)}
                          >
                            <MdEdit /> Role
                          </button>
                          {u.accountStatus === "invited" && (
                            <button
                              type="button"
                              className="extras-btn-secondary"
                              onClick={() => handleResendInvite(u)}
                              title="Resend & copy invite link"
                            >
                              <MdSend /> Resend
                            </button>
                          )}
                          {u.accountStatus !== "invited" && ADMIN_STAFF_ROLES.includes(u.role) && (
                            <button
                              type="button"
                              className="extras-btn-secondary"
                              onClick={() => handleToggleSuspend(u)}
                              title={u.accountStatus === "suspended" ? "Reactivate account" : "Suspend account"}
                            >
                              {u.accountStatus === "suspended" ? <MdCheckCircle /> : <MdBlock />}
                              {u.accountStatus === "suspended" ? " Activate" : " Suspend"}
                            </button>
                          )}
                          {(ADMIN_STAFF_ROLES.includes(u.role) || u.accountStatus === "invited") && (
                            <button
                              type="button"
                              className="extras-btn-secondary"
                              style={{ color: "#dc2626" }}
                              onClick={() => handleRemoveStaff(u)}
                              title="Remove staff access"
                            >
                              <MdDeleteOutline />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* EDIT ROLE & GRANULAR PERMISSIONS MODAL */}
      {editTarget && (
        <div
          className="extras-modal-backdrop"
          onClick={() => !savingEdit && setEditTarget(null)}
        >
          <div
            className="extras-modal"
            style={{ maxWidth: 740 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <h3 style={{ margin: 0 }}>
                  Edit Role & Permissions: {editTarget.name}
                </h3>
                <small style={{ color: "#64748b" }}>{editTarget.email}</small>
              </div>
              <button
                type="button"
                className="extras-btn-secondary"
                onClick={() => setEditTarget(null)}
              >
                <MdClose />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} style={{ marginTop: 16 }}>
              <div
                style={{
                  display: "flex",
                  gap: 12,
                  alignItems: "flex-end",
                  flexWrap: "wrap",
                }}
              >
                <label
                  style={{
                    display: "grid",
                    gap: 6,
                    fontSize: 13,
                    fontWeight: 600,
                    flex: 1,
                    minWidth: 200,
                  }}
                >
                  Assigned Role
                  <select
                    className="extras-select"
                    value={editRole}
                    onChange={(e) => handleEditRoleSelect(e.target.value)}
                  >
                    {ADMIN_STAFF_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                    <option value="user">Customer (No Admin Access)</option>
                  </select>
                </label>

                {editRole !== "admin" && editRole !== "user" && (
                  <button
                    type="button"
                    className="extras-btn-secondary"
                    onClick={() =>
                      setEditPermissions(
                        JSON.parse(JSON.stringify(ROLE_PRESETS[editRole] || {}))
                      )
                    }
                  >
                    <MdRestore /> Reset to {ROLE_LABELS[editRole]} Preset
                  </button>
                )}
              </div>

              {editRole === "admin" ? (
                <div
                  style={{
                    marginTop: 14,
                    padding: 12,
                    borderRadius: 8,
                    background: "#ecfdf5",
                    color: "#166534",
                    fontSize: 13.5,
                    fontWeight: 600,
                  }}
                >
                  <MdCheck style={{ verticalAlign: "middle", marginRight: 4 }} />
                  Admin has unrestricted access to all modules and actions.
                </div>
              ) : editRole === "user" ? (
                <div
                  style={{
                    marginTop: 14,
                    padding: 12,
                    borderRadius: 8,
                    background: "#f1f5f9",
                    color: "#475569",
                    fontSize: 13.5,
                  }}
                >
                  Customer accounts have no access to the admin portal.
                </div>
              ) : (
                renderPermissionMatrix(editPermissions, setEditPermissions)
              )}

              <div className="extras-modal-actions">
                <button
                  type="button"
                  className="extras-btn-secondary"
                  disabled={savingEdit}
                  onClick={() => setEditTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="extras-btn-primary"
                  disabled={savingEdit}
                >
                  {savingEdit ? "Saving..." : "Save Role & Permissions"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE STAFF MODAL */}
      {createOpen && (
        <div
          className="extras-modal-backdrop"
          onClick={() => !creatingStaff && setCreateOpen(false)}
        >
          <div
            className="extras-modal"
            style={{ maxWidth: 740 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <h3 style={{ margin: 0 }}>Create Staff Member</h3>
              <button
                type="button"
                className="extras-btn-secondary"
                onClick={() => setCreateOpen(false)}
              >
                <MdClose />
              </button>
            </div>

            <form onSubmit={handleCreateStaff} className="extras-form-grid">
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: 12,
                }}
              >
                <label>
                  Full Name *
                  <input
                    type="text"
                    required
                    value={newStaff.name}
                    onChange={(e) =>
                      setNewStaff((p) => ({ ...p, name: e.target.value }))
                    }
                    style={{
                      padding: 9,
                      borderRadius: 8,
                      border: "1px solid #cbd5e1",
                    }}
                  />
                </label>

                <label>
                  Email *
                  <input
                    type="email"
                    required
                    value={newStaff.email}
                    onChange={(e) =>
                      setNewStaff((p) => ({ ...p, email: e.target.value }))
                    }
                    style={{
                      padding: 9,
                      borderRadius: 8,
                      border: "1px solid #cbd5e1",
                    }}
                  />
                </label>

                <label>
                  Password *
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newStaff.password}
                    onChange={(e) =>
                      setNewStaff((p) => ({ ...p, password: e.target.value }))
                    }
                    style={{
                      padding: 9,
                      borderRadius: 8,
                      border: "1px solid #cbd5e1",
                    }}
                  />
                </label>

                <label>
                  Role *
                  <select
                    className="extras-select"
                    value={newStaff.role}
                    onChange={(e) => {
                      const r = e.target.value;
                      setNewStaff((p) => ({ ...p, role: r }));
                      setNewStaffPerms(
                        JSON.parse(JSON.stringify(ROLE_PRESETS[r] || {}))
                      );
                    }}
                  >
                    {ADMIN_STAFF_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {newStaff.role !== "admin" &&
                renderPermissionMatrix(newStaffPerms, setNewStaffPerms)}

              <div className="extras-modal-actions">
                <button
                  type="button"
                  className="extras-btn-secondary"
                  disabled={creatingStaff}
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="extras-btn-primary"
                  disabled={creatingStaff}
                >
                  {creatingStaff ? "Creating..." : "Create Staff Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INVITE TEAM MEMBER MODAL */}
      {inviteOpen && (
        <div
          className="extras-modal-backdrop"
          onClick={() => !inviting && setInviteOpen(false)}
        >
          <div
            className="extras-modal"
            style={{ maxWidth: 740 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <h3 style={{ margin: 0 }}>Invite Team Member</h3>
              <button
                type="button"
                className="extras-btn-secondary"
                onClick={() => setInviteOpen(false)}
              >
                <MdClose />
              </button>
            </div>
            <p style={{ color: "#64748b", fontSize: 13.5, marginTop: 6 }}>
              Send a 72-hour invitation link so the team member can set their own password and activate their account.
            </p>

            {lastInviteUrl && (
              <div
                style={{
                  background: "#f0fdf4",
                  border: "1px solid #bbf7d0",
                  borderRadius: 8,
                  padding: 12,
                  marginBottom: 14,
                  fontSize: 13,
                }}
              >
                <div style={{ fontWeight: 600, color: "#166534", marginBottom: 4 }}>
                  Invitation Link Ready:
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <input
                    type="text"
                    readOnly
                    value={lastInviteUrl}
                    className="extras-input"
                    style={{ flex: 1, fontSize: 12 }}
                  />
                  <button
                    type="button"
                    className="extras-btn-secondary"
                    onClick={() => {
                      navigator.clipboard?.writeText(lastInviteUrl);
                      toast.success("Invite link copied");
                    }}
                  >
                    <MdContentCopy /> Copy
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleInviteStaff}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 12,
                  marginTop: 12,
                }}
              >
                <label className="extras-field">
                  <span>Full Name *</span>
                  <input
                    type="text"
                    className="extras-input"
                    value={inviteForm.name}
                    onChange={(e) =>
                      setInviteForm((p) => ({ ...p, name: e.target.value }))
                    }
                    required
                  />
                </label>
                <label className="extras-field">
                  <span>Email *</span>
                  <input
                    type="email"
                    className="extras-input"
                    value={inviteForm.email}
                    onChange={(e) =>
                      setInviteForm((p) => ({ ...p, email: e.target.value }))
                    }
                    required
                  />
                </label>
                <label className="extras-field">
                  <span>Designation</span>
                  <input
                    type="text"
                    className="extras-input"
                    placeholder="e.g. Support Lead"
                    value={inviteForm.designation}
                    onChange={(e) =>
                      setInviteForm((p) => ({ ...p, designation: e.target.value }))
                    }
                  />
                </label>
                <label className="extras-field">
                  <span>Role *</span>
                  <select
                    className="extras-select"
                    value={inviteForm.role}
                    onChange={(e) => {
                      const r = e.target.value;
                      setInviteForm((p) => ({ ...p, role: r }));
                      setInvitePerms(
                        JSON.parse(JSON.stringify(ROLE_PRESETS[r] || {}))
                      );
                    }}
                  >
                    {ADMIN_STAFF_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {inviteForm.role !== "admin" &&
                renderPermissionMatrix(invitePerms, setInvitePerms)}

              <div className="extras-modal-actions">
                <button
                  type="button"
                  className="extras-btn-secondary"
                  disabled={inviting}
                  onClick={() => setInviteOpen(false)}
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="extras-btn-primary"
                  disabled={inviting}
                >
                  <MdSend /> {inviting ? "Sending..." : "Send Invitation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default RolesPermissions;
