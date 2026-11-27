import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import api from "../api/axios";
import { isStaffRole } from "../utils/rbac";
import DecathlonLogo from "../components/DecathlonLogo";
import "../styles/AdminLogin.css";

import sports1 from "../assets/images/login/sports1.png";
import sports2 from "../assets/images/login/sports2.png";
import sports3 from "../assets/images/login/sports3.png";
import sports4 from "../assets/images/login/sports4.png";
import sports5 from "../assets/images/login/sports5.png";
import sports6 from "../assets/images/login/sports6.png";

const AdminLogin = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [twoFactorStep, setTwoFactorStep] = useState(false);
  const [tempToken, setTempToken] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");

  const handleLogin = async (e) => {
    e.preventDefault();

    setError("");

    if (!email || !password) {
      const msg = "Please enter email and password";
      setError(msg);
      toast.error(msg);
      return;
    }

    try {
      setLoading(true);

      const response = await api.post("/auth/login", {
        email,
        password,
      });

      if (response.data?.requires2FA) {
        setTempToken(response.data.tempToken);
        setTwoFactorStep(true);
        setTwoFactorCode("");
        toast("Enter your 6-digit authenticator code", { icon: "🔐" });
        return;
      }

      const { token, user } = response.data;

      if (!isStaffRole(user.role)) {
        const authMsg = "You are not authorized to access the admin portal";
        setError(authMsg);
        toast.error(authMsg);
        return;
      }

      localStorage.setItem("adminToken", token);
      localStorage.setItem("adminUser", JSON.stringify(user));

      // Admin session stored

      toast.success(`Welcome back, ${user.name || "Admin"}!`);
      navigate("/dashboard");
    } catch (error) {
      const errorMsg =
        error.response?.data?.message || "Login failed. Please check your credentials.";
      setError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2FA = async (e) => {
    e.preventDefault();
    setError("");

    if (!twoFactorCode.trim()) {
      const msg = "Please enter your 6-digit authenticator or backup code";
      setError(msg);
      toast.error(msg);
      return;
    }

    try {
      setLoading(true);
      const response = await api.post("/auth/2fa/verify-login", {
        tempToken,
        code: twoFactorCode.trim(),
      });

      const { token, user } = response.data;

      if (!isStaffRole(user.role)) {
        const authMsg = "You are not authorized to access the admin portal";
        setError(authMsg);
        toast.error(authMsg);
        return;
      }

      localStorage.setItem("adminToken", token);
      localStorage.setItem("adminUser", JSON.stringify(user));
      toast.success(`Welcome back, ${user.name || "Admin"}!`);
      navigate("/dashboard");
    } catch (err) {
      const errorMsg =
        err.response?.data?.message || "Invalid verification code.";
      setError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-login-page">

      {/* LEFT SECTION */}
      <div className="admin-login-left">

        <div className="left-images">
          <img src={sports1} alt="Sport" />
          <img src={sports2} alt="Sport" />
          <img src={sports3} alt="Sport" />
          <img src={sports4} alt="Sport" />
          <img src={sports5} alt="Sport" />
          <img src={sports6} alt="Sport" />
        </div>

        <div className="left-text">
          Bring people{" "}
          <strong>together</strong> through{" "}
          <strong>sport</strong> to make wellbeing{" "}
          <strong>accessible for all</strong>
        </div>

      </div>

      {/* RIGHT SECTION */}
      <div className="admin-login-right">

        <div className="login-container">

          <div className="admin-logo">
            <DecathlonLogo height={24} />
          </div>

          <h1>{twoFactorStep ? "Two-Factor Verification" : "Hello teammate!"}</h1>

          {!twoFactorStep ? (
            <form onSubmit={handleLogin}>

              <label>Username</label>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />

              <label>Password</label>

              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />

              {error && (
                <p className="login-error">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
              >
                {loading ? "Signing in..." : "Sign On"}
              </button>

            </form>
          ) : (
            <form onSubmit={handleVerify2FA}>
              <p style={{ fontSize: 13.5, color: "#475569", marginBottom: 14 }}>
                Enter the 6-digit code from your authenticator app or an 8-character backup code.
              </p>

              <label>Verification Code</label>

              <input
                type="text"
                value={twoFactorCode}
                onChange={(e) => setTwoFactorCode(e.target.value)}
                placeholder="123456 or XXXX-XXXX"
                autoFocus
              />

              {error && (
                <p className="login-error">
                  {error}
                </p>
              )}

              <button type="submit" disabled={loading}>
                {loading ? "Verifying..." : "Verify & Sign In"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setTwoFactorStep(false);
                  setTempToken("");
                  setTwoFactorCode("");
                  setError("");
                }}
                style={{
                  marginTop: 10,
                  background: "transparent",
                  color: "#475569",
                  border: "1px solid #cbd5e1",
                }}
              >
                Back to Login
              </button>
            </form>
          )}

          <div className="login-links">
            <span role="button" tabIndex={0} onClick={() => toast("Sign in first, then update your password under Admin Profile → Security.")}>Change my password</span>
            <span>|</span>
            <span role="button" tabIndex={0} onClick={() => toast("Please contact your system administrator to reset admin credentials.")}>Forgotten password ?</span>
          </div>

          <div className="language">
            English (India)
          </div>

        </div>

      </div>

    </div>
  );
};

export default AdminLogin;