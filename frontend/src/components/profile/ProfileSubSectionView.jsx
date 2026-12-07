import React, { useState, useEffect } from "react";
import { FiChevronLeft, FiCheck, FiAlertTriangle } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import api from "../../api/axios";

const SPORTS_LIST = [
  "Running",
  "Cycling",
  "Hiking & Trekking",
  "Fitness & Gym",
  "Swimming",
  "Football",
  "Badminton",
  "Yoga",
  "Cricket",
  "Camping",
  "Tennis",
  "Skating",
];

const STORES_LIST = [
  "Decathlon Zirakpur (Chandigarh)",
  "Decathlon Mohali",
  "Decathlon Ludhiana",
  "Decathlon Ambience Mall (Gurugram)",
  "Decathlon Rohini (New Delhi)",
  "Decathlon Noida",
  "Decathlon Bengaluru Bannerghatta",
  "Decathlon Mumbai Thane",
];

const FITNESS_APPS = [
  { id: "strava", name: "Strava", desc: "Sync runs, rides, and outdoor activities." },
  { id: "garmin", name: "Garmin Connect", desc: "Sync workouts and performance metrics." },
  { id: "google-fit", name: "Google Fit", desc: "Sync daily steps and active minutes." },
  { id: "apple-health", name: "Apple Health", desc: "Sync health and activity rings." },
];

const STORAGE_KEY = "decathlon_profile_settings";

const loadSettings = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const maskEmail = (email) => {
  if (!email || !email.includes("@")) return "your registered email";
  const [local, domain] = email.split("@");
  const visible = local.slice(0, Math.min(4, local.length));
  return `${visible}${"*".repeat(Math.max(local.length - visible.length, 4))}@${domain}`;
};

const ProfileSubSectionView = ({
  activeTab,
  userEmail,
  onBack,
  onLogout,
  onLoyaltyUpdated,
}) => {
  const navigate = useNavigate();
  const [settings, setSettings] = useState(() => ({
    favouriteStore: "Decathlon Zirakpur (Chandigarh)",
    favouriteSports: ["Running", "Fitness & Gym"],
    connectedApps: {},
    topSize: "M",
    bottomSize: "32",
    shoeSize: "UK 8",
    productRecommendations: true,
    loyaltyJoined: true,
    visitedWebsitesTracking: true,
    thirdPartyAccess: { google: true, stripe: true },
    ...loadSettings(),
  }));

  const [deleteStep, setDeleteStep] = useState("info"); // 'info' | 'method' | 'verify'
  const [deleteOtp, setDeleteOtp] = useState("");
  const [sendingDeleteOtp, setSendingDeleteOtp] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Loyalty & Wallet state
  const [loyaltySummary, setLoyaltySummary] = useState(null);
  const [loadingLoyalty, setLoadingLoyalty] = useState(false);
  const [redeemingPts, setRedeemingPts] = useState(false);
  const [customPointsInput, setCustomPointsInput] = useState("200");

  useEffect(() => {
    if (activeTab === "rewards-shop" || activeTab === "points-history") {
      const fetchLoyalty = async () => {
        try {
          setLoadingLoyalty(true);
          const res = await api.get("/loyalty/summary");
          setLoyaltySummary(res.data);
        } catch (err) {
          console.error("Failed to fetch loyalty summary:", err);
        } finally {
          setLoadingLoyalty(false);
        }
      };
      fetchLoyalty();
    }
  }, [activeTab]);

  const handleRedeemPoints = async (pts) => {
    const numericPts = Math.floor(Number(pts));
    const availablePts = Number(loyaltySummary?.loyaltyPoints || 0);

    if (!Number.isFinite(numericPts) || numericPts <= 0) {
      toast.error("Please enter a valid points amount");
      return;
    }

    if (numericPts > availablePts) {
      toast.error(
        `Insufficient loyalty points balance (Available: ${availablePts} pts)`
      );
      return;
    }

    if (numericPts < 100 || numericPts % 100 !== 0) {
      toast.error("Points to redeem must be a multiple of 100 (minimum 100 pts)");
      return;
    }

    try {
      setRedeemingPts(true);
      const res = await api.post("/loyalty/redeem", { points: numericPts });
      toast.success(res.data?.message || "Points redeemed to wallet!");
      setLoyaltySummary((prev) => ({
        ...(prev || {}),
        walletBalance: res.data.walletBalance,
        loyaltyPoints: res.data.loyaltyPoints,
        loyaltyTier: res.data.loyaltyTier,
        transactions: res.data.transactions || prev?.transactions || [],
      }));
      if (onLoyaltyUpdated) {
        onLoyaltyUpdated({
          walletBalance: res.data.walletBalance,
          loyaltyPoints: res.data.loyaltyPoints,
          loyaltyTier: res.data.loyaltyTier,
        });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to redeem points");
    } finally {
      setRedeemingPts(false);
    }
  };

  useEffect(() => {
    if (activeTab !== "delete-account") {
      setDeleteStep("info");
      setDeleteOtp("");
    }
  }, [activeTab]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
  }, [settings]);

  const updateSetting = (key, value, message) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    if (message) toast.success(message);
  };

  const toggleSport = (sport) => {
    setSettings((prev) => {
      const exists = prev.favouriteSports.includes(sport);
      const next = exists
        ? prev.favouriteSports.filter((s) => s !== sport)
        : [...prev.favouriteSports, sport];
      return { ...prev, favouriteSports: next };
    });
  };

  const toggleApp = (appId, appName) => {
    setSettings((prev) => {
      const nextConnected = !prev.connectedApps[appId];
      toast.success(
        nextConnected ? `${appName} connected` : `${appName} disconnected`
      );
      return {
        ...prev,
        connectedApps: { ...prev.connectedApps, [appId]: nextConnected },
      };
    });
  };

  const renderBody = () => {
    switch (activeTab) {
      case "favourite-store":
        return (
          <div className="subview-card">
            <h1 className="subview-title">Favourite store</h1>
            <p className="subview-subtitle">
              Choose your preferred Decathlon store for quick stock checks, Click &amp; Collect, and local events.
            </p>
            <div className="subview-list">
              {STORES_LIST.map((store) => {
                const selected = settings.favouriteStore === store;
                return (
                  <button
                    key={store}
                    type="button"
                    className={`subview-option-row ${selected ? "selected" : ""}`}
                    onClick={() =>
                      updateSetting("favouriteStore", store, `Favourite store set to ${store}`)
                    }
                  >
                    <span>{store}</span>
                    {selected && <FiCheck className="subview-check" />}
                  </button>
                );
              })}
            </div>
          </div>
        );

      case "favourite-sports":
        return (
          <div className="subview-card">
            <h1 className="subview-title">Favourite sports</h1>
            <p className="subview-subtitle">
              Tell us which sports you practice so we can tailor gear, guides, and events for you.
            </p>
            <div className="subview-chips">
              {SPORTS_LIST.map((sport) => {
                const active = settings.favouriteSports.includes(sport);
                return (
                  <button
                    key={sport}
                    type="button"
                    className={`subview-chip ${active ? "active" : ""}`}
                    onClick={() => toggleSport(sport)}
                  >
                    {active && <FiCheck />}
                    <span>{sport}</span>
                  </button>
                );
              })}
            </div>
            <div className="subview-actions">
              <button
                type="button"
                className="subview-primary-btn"
                onClick={() => toast.success("Favourite sports saved")}
              >
                Save sports preferences
              </button>
            </div>
          </div>
        );

      case "connected-apps":
        return (
          <div className="subview-card">
            <h1 className="subview-title">Connected apps</h1>
            <p className="subview-subtitle">
              Connect your fitness apps to sync sports activities and earn Sporty Rewards points.
            </p>
            <div className="subview-rows">
              {FITNESS_APPS.map((app) => {
                const connected = Boolean(settings.connectedApps[app.id]);
                return (
                  <div key={app.id} className="subview-toggle-row">
                    <div>
                      <h3>{app.name}</h3>
                      <p>{app.desc}</p>
                    </div>
                    <button
                      type="button"
                      className={connected ? "subview-outline-btn" : "subview-primary-btn"}
                      onClick={() => toggleApp(app.id, app.name)}
                    >
                      {connected ? "Disconnect" : "Connect"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );

      case "size-guide":
        return (
          <div className="subview-card">
            <h1 className="subview-title">Your size guide</h1>
            <p className="subview-subtitle">
              Save your regular sizes for faster product selection across apparel and footwear.
            </p>
            <div className="subview-form-grid">
              <label className="subview-field">
                <span>Tops &amp; T-Shirts</span>
                <select
                  value={settings.topSize}
                  onChange={(e) => updateSetting("topSize", e.target.value)}
                >
                  {["XS", "S", "M", "L", "XL", "2XL"].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>

              <label className="subview-field">
                <span>Bottoms / Waist</span>
                <select
                  value={settings.bottomSize}
                  onChange={(e) => updateSetting("bottomSize", e.target.value)}
                >
                  {["28", "30", "32", "34", "36", "38"].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>

              <label className="subview-field">
                <span>Footwear (UK)</span>
                <select
                  value={settings.shoeSize}
                  onChange={(e) => updateSetting("shoeSize", e.target.value)}
                >
                  {["UK 5", "UK 6", "UK 7", "UK 8", "UK 9", "UK 10", "UK 11"].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="subview-actions">
              <button
                type="button"
                className="subview-primary-btn"
                onClick={() => toast.success("Size preferences saved")}
              >
                Save sizes
              </button>
            </div>
          </div>
        );

      case "product-recommendations":
        return (
          <div className="subview-card">
            <h1 className="subview-title">Product recommendations</h1>
            <p className="subview-subtitle">
              Control whether we use your sports profile and browsing history to recommend products.
            </p>
            <div className="subview-toggle-row">
              <div>
                <h3>Personalized product recommendations</h3>
                <p>Show gear tailored to your favourite sports and past orders.</p>
              </div>
              <button
                type="button"
                className={settings.productRecommendations ? "subview-primary-btn" : "subview-outline-btn"}
                onClick={() =>
                  updateSetting(
                    "productRecommendations",
                    !settings.productRecommendations,
                    `Product recommendations ${!settings.productRecommendations ? "enabled" : "disabled"}`
                  )
                }
              >
                {settings.productRecommendations ? "Enabled" : "Disabled"}
              </button>
            </div>
          </div>
        );

      case "loyalty-program":
        return (
          <div className="subview-card">
            <h1 className="subview-title">Join our loyalty program</h1>
            <p className="subview-subtitle">
              Earn points on every purchase and sports activity, and redeem them for vouchers.
            </p>
            <div className="subview-toggle-row">
              <div>
                <h3>Decathlon Membership &amp; Sporty Rewards</h3>
                <p>
                  {settings.loyaltyJoined
                    ? "You are currently enrolled in the Decathlon loyalty program."
                    : "Enroll for free to start collecting points on purchases."}
                </p>
              </div>
              <button
                type="button"
                className={settings.loyaltyJoined ? "subview-outline-btn" : "subview-primary-btn"}
                onClick={() =>
                  updateSetting(
                    "loyaltyJoined",
                    !settings.loyaltyJoined,
                    settings.loyaltyJoined
                      ? "Left loyalty program"
                      : "Joined Decathlon loyalty program!"
                  )
                }
              >
                {settings.loyaltyJoined ? "Enrolled" : "Join now"}
              </button>
            </div>
          </div>
        );

      case "visited-websites":
        return (
          <div className="subview-card">
            <h1 className="subview-title">Visited websites &amp; apps</h1>
            <p className="subview-subtitle">
              Manage how Decathlon websites and mobile apps remember your activity for a smoother experience.
            </p>
            <div className="subview-toggle-row">
              <div>
                <h3>Activity &amp; cookie personalization</h3>
                <p>Allow saving recently viewed items and category preferences across sessions.</p>
              </div>
              <button
                type="button"
                className={settings.visitedWebsitesTracking ? "subview-primary-btn" : "subview-outline-btn"}
                onClick={() =>
                  updateSetting(
                    "visitedWebsitesTracking",
                    !settings.visitedWebsitesTracking,
                    "Website & app activity preference updated"
                  )
                }
              >
                {settings.visitedWebsitesTracking ? "Allowed" : "Paused"}
              </button>
            </div>
          </div>
        );

      case "third-party-access":
        return (
          <div className="subview-card">
            <h1 className="subview-title">Manage third-party access</h1>
            <p className="subview-subtitle">
              Review external services linked to your Decathlon account.
            </p>
            <div className="subview-rows">
              <div className="subview-toggle-row">
                <div>
                  <h3>Google Sign-In</h3>
                  <p>Used for one-click authentication with your Google account.</p>
                </div>
                <button
                  type="button"
                  className={settings.thirdPartyAccess?.google ? "subview-outline-btn" : "subview-primary-btn"}
                  onClick={() => {
                    const next = !settings.thirdPartyAccess?.google;
                    updateSetting(
                      "thirdPartyAccess",
                      { ...settings.thirdPartyAccess, google: next },
                      next ? "Google Sign-In access enabled" : "Google Sign-In access revoked"
                    );
                  }}
                >
                  {settings.thirdPartyAccess?.google ? "Revoke" : "Allow"}
                </button>
              </div>
            </div>
          </div>
        );

      case "device-connections":
        return (
          <div className="subview-card">
            <h1 className="subview-title">Manage device connections</h1>
            <p className="subview-subtitle">
              Devices currently signed in to your Decathlon account.
            </p>
            <div className="subview-rows">
              <div className="subview-toggle-row">
                <div>
                  <h3>Current Browser Session</h3>
                  <p>{navigator.userAgent.split(")")[0]}) • Active now</p>
                </div>
                <span className="subview-badge-active">Active</span>
              </div>
            </div>
            <div className="subview-actions">
              <button
                type="button"
                className="subview-outline-btn"
                onClick={() => {
                  toast.success("Signed out of this session");
                  onLogout();
                }}
              >
                Sign out from this device
              </button>
            </div>
          </div>
        );

      case "delete-account": {
        const handleSendDeleteOtp = async () => {
          const token = localStorage.getItem("token");
          try {
            setSendingDeleteOtp(true);
            const res = await api.post(
              "/user/account/delete-otp",
              {},
              token ? { headers: { Authorization: `Bearer ${token}` } } : {}
            );
            toast.success(res.data?.message || "Verification code sent to your email");
            setDeleteStep("verify");
          } catch (error) {
            toast.error(error.response?.data?.message || "Failed to send verification code");
          } finally {
            setSendingDeleteOtp(false);
          }
        };

        const handleConfirmDeleteAccount = async (e) => {
          e.preventDefault();
          if (!deleteOtp.trim()) {
            toast.error("Please enter the verification code sent to your email");
            return;
          }
          const token = localStorage.getItem("token");
          try {
            setDeletingAccount(true);
            const res = await api.delete("/user/account", {
              headers: token ? { Authorization: `Bearer ${token}` } : {},
              data: { otp: deleteOtp.trim() },
            });
            localStorage.removeItem("token");
            localStorage.removeItem("user");
            localStorage.removeItem("decathlon_profile_settings");
            localStorage.removeItem("decathlon_recent_searches");
            localStorage.removeItem("decathlon_delivery_location");
            window.dispatchEvent(new Event("authChanged"));
            toast.success(res.data?.message || "Your account has been permanently deleted");
            navigate("/", { replace: true });
          } catch (error) {
            toast.error(error.response?.data?.message || "Failed to delete account");
          } finally {
            setDeletingAccount(false);
          }
        };

        return (
          <div className="subview-card subview-danger-card">
            <div className="subview-danger-header">
              <FiAlertTriangle />
              <h1 className="subview-title">Delete my account</h1>
            </div>

            {deleteStep === "info" && (
              <>
                <p className="subview-subtitle">
                  You are about to request the deletion of your Decathlon account.{" "}
                  <strong>
                    If you continue with this deletion process, you will lose access to all Decathlon
                    services through this account and your personal data (profile, saved addresses,
                    wishlist, and loyalty points) will be permanently deleted.
                  </strong>
                </p>
                <p className="subview-subtitle">
                  To complete the deletion of your account, you will be asked to confirm your identity
                  by entering a one-time verification code sent to your registered email address.
                </p>
                <div className="subview-actions">
                  <button
                    type="button"
                    className="subview-primary-btn"
                    onClick={() => setDeleteStep("method")}
                  >
                    Delete my account
                  </button>
                </div>
              </>
            )}

            {deleteStep === "method" && (
              <>
                <p className="subview-subtitle">
                  Choose a communication method to receive a one-time code to confirm the deletion of
                  your account:
                </p>
                <div className="subview-list">
                  <label className="subview-option-row selected" style={{ justifyContent: "flex-start", gap: "10px" }}>
                    <input type="radio" name="delete-otp-method" checked readOnly />
                    <span>By email at {maskEmail(userEmail)}</span>
                  </label>
                </div>
                <div className="subview-actions">
                  <button
                    type="button"
                    className="subview-primary-btn"
                    disabled={sendingDeleteOtp}
                    onClick={handleSendDeleteOtp}
                  >
                    {sendingDeleteOtp ? "Sending code..." : "Receive a one-time code"}
                  </button>
                  <button
                    type="button"
                    className="subview-outline-btn"
                    disabled={sendingDeleteOtp}
                    onClick={() => setDeleteStep("info")}
                  >
                    Back
                  </button>
                </div>
              </>
            )}

            {deleteStep === "verify" && (
              <form onSubmit={handleConfirmDeleteAccount}>
                <p className="subview-subtitle">
                  Enter the 6-digit verification code sent to <strong>{maskEmail(userEmail)}</strong>{" "}
                  to permanently delete your account.
                </p>
                <label className="subview-field">
                  <span>One-time verification code</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={deleteOtp}
                    onChange={(e) => setDeleteOtp(e.target.value.replace(/\D/g, ""))}
                    placeholder="Enter 6-digit OTP"
                    disabled={deletingAccount}
                    required
                  />
                </label>
                <div className="subview-actions">
                  <button
                    type="submit"
                    className="subview-danger-btn"
                    disabled={deletingAccount || deleteOtp.trim().length < 6}
                  >
                    {deletingAccount ? "Deleting account..." : "Confirm & Delete Account"}
                  </button>
                  <button
                    type="button"
                    className="subview-outline-btn"
                    disabled={sendingDeleteOtp || deletingAccount}
                    onClick={handleSendDeleteOtp}
                  >
                    {sendingDeleteOtp ? "Sending..." : "Resend code"}
                  </button>
                </div>
              </form>
            )}
          </div>
        );
      }

      case "rewards-shop": {
        const pts = Number(loyaltySummary?.loyaltyPoints || 0);
        const wallet = Number(loyaltySummary?.walletBalance || 0);
        const tier = loyaltySummary?.loyaltyTier || "Bronze";
        const presets = [
          { points: 100, inr: 50 },
          { points: 200, inr: 100 },
          { points: 500, inr: 250 },
          { points: 1000, inr: 500 },
        ];
        return (
          <div className="subview-card">
            <h1 className="subview-title">Rewards Shop &amp; Decathlon Wallet</h1>
            <p className="subview-subtitle">
              Convert your loyalty points into instant Decathlon Wallet cash (200 pts = ₹100) and spend it at checkout.
            </p>

            {loadingLoyalty && !loyaltySummary ? (
              <p className="subview-subtitle">Loading your rewards...</p>
            ) : (
              <>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                    gap: "12px",
                    marginBottom: "20px",
                  }}
                >
                  <div className="subview-info-box" style={{ margin: 0 }}>
                    <small style={{ color: "#64748b" }}>Available Points</small>
                    <div style={{ fontSize: "1.4rem", fontWeight: 700, color: "#0082c3" }}>
                      {pts} pts
                    </div>
                  </div>
                  <div className="subview-info-box" style={{ margin: 0 }}>
                    <small style={{ color: "#64748b" }}>Wallet Balance</small>
                    <div style={{ fontSize: "1.4rem", fontWeight: 700, color: "#15803d" }}>
                      ₹{wallet.toLocaleString("en-IN")}
                    </div>
                  </div>
                  <div className="subview-info-box" style={{ margin: 0 }}>
                    <small style={{ color: "#64748b" }}>Club Tier</small>
                    <div style={{ fontSize: "1.4rem", fontWeight: 700, color: "#0f172a" }}>
                      {tier}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                    gap: "12px",
                    marginBottom: "20px",
                  }}
                >
                  {presets.map((p) => {
                    const canAfford = pts >= p.points;
                    return (
                      <div
                        key={p.points}
                        style={{
                          border: "1px solid #e2e8f0",
                          borderRadius: "10px",
                          padding: "14px",
                          background: "#ffffff",
                          display: "flex",
                          flexDirection: "column",
                          justifyContent: "space-between",
                          gap: "10px",
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: "1.05rem", color: "#0f172a" }}>
                            ₹{p.inr} Wallet Cash
                          </div>
                          <div style={{ fontSize: "0.85rem", color: "#64748b" }}>
                            Redeem {p.points} points
                          </div>
                        </div>
                        <button
                          type="button"
                          className="subview-primary-btn"
                          disabled={!canAfford || redeemingPts}
                          onClick={() => handleRedeemPoints(p.points)}
                        >
                          {redeemingPts
                            ? "Redeeming..."
                            : canAfford
                            ? `Redeem ${p.points} pts`
                            : `Need ${p.points - pts} more`}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <form
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleRedeemPoints(customPointsInput);
                  }}
                  style={{
                    display: "flex",
                    gap: "10px",
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <input
                    type="number"
                    min={100}
                    step={100}
                    value={customPointsInput}
                    onChange={(e) => setCustomPointsInput(e.target.value)}
                    className="subview-input"
                    style={{ maxWidth: "200px", margin: 0 }}
                    placeholder="Multiple of 100 pts"
                  />
                  <button
                    type="submit"
                    className="subview-outline-btn"
                    disabled={redeemingPts}
                  >
                    Redeem Custom Points
                  </button>
                </form>
              </>
            )}
          </div>
        );
      }

      case "points-history": {
        const txList = loyaltySummary?.transactions || [];
        return (
          <div className="subview-card">
            <h1 className="subview-title">Points &amp; Wallet History</h1>
            <p className="subview-subtitle">
              Track every loyalty point earned, redeemed, and wallet transaction.
            </p>
            {loadingLoyalty && !loyaltySummary ? (
              <p className="subview-subtitle">Loading history...</p>
            ) : txList.length === 0 ? (
              <div className="subview-info-box">
                No points or wallet transactions yet. Earn 1 point for every ₹100 spent on delivered orders!
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {txList.map((tx) => (
                  <div
                    key={tx._id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "12px 14px",
                      border: "1px solid #e2e8f0",
                      borderRadius: "8px",
                      background: "#ffffff",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, color: "#0f172a" }}>
                        {tx.description || tx.category}
                      </div>
                      <small style={{ color: "#64748b" }}>
                        {tx.category.toUpperCase()} •{" "}
                        {new Date(tx.createdAt).toLocaleString("en-IN")}
                      </small>
                    </div>
                    <strong
                      style={{
                        color: tx.type === "credit" ? "#16a34a" : "#dc2626",
                      }}
                    >
                      {tx.type === "credit" ? "+" : "-"}
                      {tx.category === "wallet"
                        ? `₹${tx.amount}`
                        : `${tx.amount} pts`}
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="profile-subview-container">
      <button type="button" className="back-to-profile-btn" onClick={onBack}>
        <FiChevronLeft /> Back to profile shortcuts
      </button>
      {renderBody()}
    </div>
  );
};

export default ProfileSubSectionView;
