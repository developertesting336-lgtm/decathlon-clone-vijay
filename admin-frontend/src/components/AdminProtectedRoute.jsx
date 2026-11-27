import React from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { getCurrentAdminUser, hasPermission, isStaffRole } from "../utils/rbac";

const isAdminSessionValid = () => {
  const token = localStorage.getItem("adminToken");
  if (!token) return false;

  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const payload = JSON.parse(
      atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))
    );
    if (payload.exp && payload.exp * 1000 <= Date.now()) {
      return false;
    }
    if (payload.role && !isStaffRole(payload.role)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
};

const AccessDeniedScreen = ({ module, action }) => {
  const navigate = useNavigate();
  return (
    <div
      style={{
        minHeight: "65vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: 24,
      }}
    >
      <div
        style={{
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: 14,
          padding: "32px 28px",
          maxWidth: 440,
          boxShadow: "0 4px 16px rgba(15, 23, 42, 0.06)",
        }}
      >
        <div
          style={{
            display: "inline-block",
            background: "#fee2e2",
            color: "#b91c1c",
            fontWeight: 700,
            fontSize: 12,
            padding: "4px 10px",
            borderRadius: 999,
            marginBottom: 12,
          }}
        >
          403 • ACCESS RESTRICTED
        </div>
        <h2 style={{ margin: "0 0 8px", color: "#0f172a" }}>
          Insufficient Permissions
        </h2>
        <p style={{ margin: "0 0 20px", color: "#64748b", fontSize: 14 }}>
          Your role does not have <strong>{module}:{action}</strong> access.
          Contact an Administrator if you need this permission.
        </p>
        <button
          type="button"
          onClick={() => navigate("/dashboard")}
          style={{
            background: "#3548c4",
            color: "#ffffff",
            border: "none",
            borderRadius: 8,
            padding: "10px 18px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Back to Dashboard
        </button>
      </div>
    </div>
  );
};

const AdminProtectedRoute = ({ children, module, action = "view" }) => {
  const location = useLocation();

  if (!isAdminSessionValid()) {
    localStorage.removeItem("adminToken");
    localStorage.removeItem("adminUser");
    return (
      <Navigate
        to="/"
        replace
        state={{
          from: location.pathname,
        }}
      />
    );
  }

  if (module) {
    const currentUser = getCurrentAdminUser();
    if (!hasPermission(currentUser, module, action)) {
      return <AccessDeniedScreen module={module} action={action} />;
    }
  }

  return children;
};

export default AdminProtectedRoute;
