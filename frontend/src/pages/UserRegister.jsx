import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { IoHomeOutline } from "react-icons/io5";
import { MdCheckCircleOutline } from "react-icons/md";
import { FaFacebook, FaApple } from "react-icons/fa";

import toast from "react-hot-toast";

import api from "../api/axios";
import DecathlonLogo from "../components/DecathlonLogo";
import GoogleAuthButton from "../components/auth/GoogleAuthButton";
import "../styles/UserRegister.css";

const UserRegister = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const [registerType, setRegisterType] = useState("email");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [referralCode, setReferralCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (
      params.get("ref") ||
      sessionStorage.getItem("pending_referral_code") ||
      ""
    ).toUpperCase();
  });
  const [referralStatus, setReferralStatus] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const refParam = params.get("ref");
    if (refParam) {
      const upper = refParam.trim().toUpperCase();
      setReferralCode(upper);
      sessionStorage.setItem("pending_referral_code", upper);
    }
  }, [location.search]);

  useEffect(() => {
    const clean = referralCode.trim().toUpperCase();
    if (!clean) {
      setReferralStatus(null);
      sessionStorage.removeItem("pending_referral_code");
      return;
    }
    sessionStorage.setItem("pending_referral_code", clean);
    const timer = setTimeout(() => {
      api
        .get(`/referrals/validate/${encodeURIComponent(clean)}`)
        .then((res) => {
          if (res.data?.valid) {
            setReferralStatus({
              valid: true,
              message: `Invited by ${res.data.referrerName}! Get ₹${res.data.refereeRewardAmount} welcome wallet bonus.`,
            });
          } else {
            setReferralStatus({
              valid: false,
              message: res.data?.message || "Invalid referral code",
            });
          }
        })
        .catch((err) => {
          setReferralStatus({
            valid: false,
            message: err.response?.data?.message || "Invalid referral code",
          });
        });
    }, 350);
    return () => clearTimeout(timer);
  }, [referralCode]);

  const handleNext = async () => {
    const value = registerType === "email" ? email.trim() : phone.trim();

    // Validate input
    // Value extracted

    if (!value) {
      toast.error(
        registerType === "email"
          ? "Email is required"
          : "Phone number is required",
      );
      return;
    }

    try {
      setLoading(true);

      const payload =
        registerType === "email"
          ? {
              type: "email",
              email: value,
            }
          : {
              type: "phone",
              phone: value,
            };

      // Dispatch registration OTP

      const response = await api.post("/registration/send-otp", payload);

      // Registration OTP dispatched

      toast.success(response.data.message || "OTP sent successfully");

      navigate("/verify-otp", {
        state: {
          mode: "register",
          type: registerType,
          email: registerType === "email" ? value : "",
          phone: registerType === "phone" ? value : "",
          referralCode: referralCode.trim().toUpperCase(),
        },
      });
    } catch (error) {
      console.error("SEND OTP ERROR:", error);

      toast.error(error.response?.data?.message || "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="user-register-page">
      <header className="user-register-header">
        <button
          type="button"
          className="user-register-back"
          onClick={() => navigate("/")}
          disabled={loading}
          aria-label="Back to home"
        >
          <IoHomeOutline />
          <span>Back</span>
        </button>

        <Link to="/" className="user-register-logo" aria-label="Decathlon Home">
          <DecathlonLogo height={24} />
        </Link>
      </header>

      <section className="user-register-container">
        <h1 className="user-register-title">Let's go!</h1>

        <div className="user-register-tabs">
          <button
            type="button"
            className={registerType === "email" ? "active" : ""}
            onClick={() => setRegisterType("email")}
            disabled={loading}
          >
            E-mail
          </button>

          <button
            type="button"
            className={registerType === "phone" ? "active" : ""}
            onClick={() => setRegisterType("phone")}
            disabled={loading}
          >
            Phone number
          </button>
        </div>

        <div className="user-register-form">
          {registerType === "email" ? (
            <div className="user-register-field">
              <label>Enter an email address</label>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                disabled={loading}
              />
            </div>
          ) : (
            <div className="user-register-field">
              <label>Enter phone number</label>

              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone number"
                disabled={loading}
              />
            </div>
          )}

          <div className="user-register-field">
            <label>Referral Code (Optional)</label>
            <input
              type="text"
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
              placeholder="e.g. DCL-VIJAY12"
              disabled={loading}
            />
            {referralStatus && (
              <small
                style={{
                  display: "block",
                  marginTop: "6px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: referralStatus.valid ? "#15803d" : "#b91c1c",
                }}
              >
                {referralStatus.message}
              </small>
            )}
          </div>

          <button
            type="button"
            className="user-register-next"
            onClick={handleNext}
            disabled={loading}
          >
            {loading ? "SENDING..." : "NEXT"}
          </button>
        </div>

        <div className="user-register-social">
          <GoogleAuthButton
            text="Continue with Google"
            redirectTo="/"
          />

            <button type="button" className="register-social-btn" onClick={() => toast("Please use Google Sign-In or Email OTP to register.")}>
            <FaFacebook className="register-facebook-icon" />
            <span>Continue with Facebook</span>
          </button>

            <button type="button" className="register-social-btn" onClick={() => toast("Please use Google Sign-In or Email OTP to register.")}>
            <FaApple className="register-apple-icon" />
            <span>Continue with Apple</span>
          </button>
        </div>

        <div className="user-register-login">
          <strong>Already have an account?</strong>

          <Link to="/login">Login</Link>
        </div>

        <div className="user-register-terms">
          <p>
            By creating an account, the customer agrees to the{" "}
            <a href="#terms">Terms and Conditions</a> and{" "}
            <a href="#privacy">Privacy policies for Consumers (B2C)</a>,{" "}
            <a href="#play-terms">Terms and Conditions</a> and{" "}
            <a href="#play-privacy">
              Privacy policies for Sport Practitioners (Play)
            </a>{" "}
            and <a href="#business-terms">Terms and Conditions</a> and{" "}
            <a href="#business-privacy">
              Privacy policies for Businesses (B2B)
            </a>
            , as applicable.
          </p>
        </div>

        <div className="user-register-benefits">
          <h3>It’s better when you’re signed in</h3>

          <div className="register-benefit-item">
            <MdCheckCircleOutline />
            <span>Exclusive Deals and Sporty Rewards</span>
          </div>

          <div className="register-benefit-item">
            <MdCheckCircleOutline />
            <span>Personalised Experiences</span>
          </div>

          <div className="register-benefit-item">
            <MdCheckCircleOutline />
            <span>Faster Checkout</span>
          </div>

          <div className="register-benefit-item">
            <MdCheckCircleOutline />
            <span>Easy Returns/Exchange</span>
          </div>
        </div>

        <div className="user-register-footer">
          <span>Having trouble logging in ?</span>

          <Link to="/privacy">Privacy</Link>
        </div>

        <div className="user-register-language">
          <span className="register-india-flag">🇮🇳</span>

          <span>English</span>
        </div>

        <p className="user-register-recaptcha">
          This site is protected by reCAPTCHA.
          <span> Google Privacy Policy </span>
          applies as well as their
          <span> Terms of Service.</span>
        </p>
      </section>
    </main>
  );
};

export default UserRegister;
