import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import api from "../api/axios";
import DecathlonLogo from "../components/DecathlonLogo";
import "../styles/AdminLogin.css";

const AcceptInvite = () => {
  const { token } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const verify = async () => {
      try {
        setLoading(true);
        const res = await api.get(`/auth/admin/staff/invite/${token}`);
        const inv = res.data?.invite;
        setInvite(inv);
        setName(inv?.name || "");
      } catch (err) {
        setError(
          err.response?.data?.message || "This invitation link is invalid or has expired."
        );
      } finally {
        setLoading(false);
      }
    };
    if (token) verify();
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }
    try {
      setSubmitting(true);
      await api.post(`/auth/admin/staff/accept-invite/${token}`, {
        name: name.trim(),
        password,
      });
      toast.success("Account activated! Please sign in.");
      navigate("/");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to activate account");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-login-container" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div className="admin-login-card" style={{ maxWidth: 440, width: "100%", background: "#fff", borderRadius: 14, padding: 32, boxShadow: "0 12px 40px rgba(15,23,42,0.12)" }}>
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <DecathlonLogo />
          <h2 style={{ marginTop: 14, marginBottom: 4, color: "#0f172a" }}>
            Accept Team Invitation
          </h2>
          <p style={{ margin: 0, color: "#64748b", fontSize: 14 }}>
            Activate your Decathlon Admin Portal account
          </p>
        </div>

        {loading ? (
          <p style={{ textAlign: "center", color: "#64748b" }}>
            Verifying invitation...
          </p>
        ) : error ? (
          <div style={{ textAlign: "center" }}>
            <div style={{ background: "#fee2e2", color: "#991b1b", padding: 14, borderRadius: 8, marginBottom: 16, fontSize: 14 }}>
              {error}
            </div>
            <button
              type="button"
              className="admin-login-btn"
              onClick={() => navigate("/")}
            >
              Back to Admin Login
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8, padding: 12, marginBottom: 16, fontSize: 13.5 }}>
              <div><strong>Email:</strong> {invite.email}</div>
              <div><strong>Assigned Role:</strong> {invite.roleLabel || invite.role}</div>
              {invite.designation && (
                <div><strong>Designation:</strong> {invite.designation}</div>
              )}
            </div>

            <div className="form-group" style={{ marginBottom: 14 }}>
              <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Full Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1" }}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 14 }}>
              <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Set Password (min 8 characters)
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                placeholder="Enter a strong password"
                style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1" }}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 20 }}>
              <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Confirm Password
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                placeholder="Re-enter password"
                style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1" }}
              />
            </div>

            <button
              type="submit"
              className="admin-login-btn"
              disabled={submitting}
              style={{ width: "100%" }}
            >
              {submitting ? "Activating..." : "Activate Account"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default AcceptInvite;
