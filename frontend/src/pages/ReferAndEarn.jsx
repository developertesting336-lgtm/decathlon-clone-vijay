import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowLeft, FiCopy, FiGift, FiShare2, FiUsers, FiCheckCircle, FiClock } from "react-icons/fi";
import toast from "react-hot-toast";
import api from "../api/axios";
import Navbar from "../components/Navbar";
import Footer from "../components/pageSections/Footer/Footer";
import LoadingSpinner from "../components/common/LoadingSpinner";
import "../styles/ReferAndEarn.css";

const ReferAndEarn = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      navigate("/login", { state: { from: "/account/referrals" }, replace: true });
      return;
    }

    document.title = "Refer & Earn | Decathlon";
    api
      .get("/referrals/me", {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => {
        setData(res.data);
      })
      .catch((err) => {
        if (err.response?.status === 401) {
          navigate("/login", { replace: true });
          return;
        }
        toast.error(err.response?.data?.message || "Failed to load referrals");
      })
      .finally(() => setLoading(false));
  }, [navigate]);

  const referralCode = data?.referralCode || "";
  const inviteUrl = referralCode
    ? `${window.location.origin}/register?ref=${encodeURIComponent(referralCode)}`
    : "";

  const handleCopy = async (text, label) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied!`);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  const handleShare = async () => {
    if (!inviteUrl) return;
    const shareText = `Join Decathlon with my referral code ${referralCode} and get ₹${data?.settings?.refereeRewardAmount || 100} welcome bonus in your wallet! ${inviteUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Join Decathlon & Earn Rewards",
          text: shareText,
          url: inviteUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    handleCopy(shareText, "Invite message");
  };

  const settings = data?.settings || {};
  const stats = data?.stats || {};
  const referrals = data?.referrals || [];

  return (
    <div className="refer-page">
      <Navbar />

      <div className="refer-container">
        <button
          type="button"
          className="refer-back-btn"
          onClick={() => navigate("/account")}
        >
          <FiArrowLeft /> Back to My Account
        </button>

        {loading ? (
          <LoadingSpinner message="Loading your referral dashboard..." minHeight="40vh" />
        ) : (
          <>
            <div className="refer-hero">
              <div className="refer-hero-badge">
                <FiGift /> REFER &amp; EARN WALLET REWARDS
              </div>
              <h1>
                Invite Friends, Earn ₹{settings.referrerRewardAmount ?? 200} Each
              </h1>
              <p>
                Your friends get a{" "}
                <strong>₹{settings.refereeRewardAmount ?? 100} welcome bonus</strong>{" "}
                instantly on signup, and you earn{" "}
                <strong>₹{settings.referrerRewardAmount ?? 200}</strong> in your
                Decathlon Wallet when their first order of ₹
                {Number(settings.minQualifyingOrderAmount ?? 999).toLocaleString("en-IN")}
                + is {settings.rewardTriggerStatus === "confirmed" ? "confirmed" : "delivered"}.
              </p>

              {settings.isEnabled === false && (
                <div className="refer-paused-banner">
                  The referral program is currently paused. Existing rewards remain in your wallet.
                </div>
              )}

              <div className="refer-share-box">
                <div className="refer-code-block">
                  <span>Your Referral Code</span>
                  <strong>{referralCode || "—"}</strong>
                </div>

                <div className="refer-share-actions">
                  <button
                    type="button"
                    className="refer-btn-outline"
                    onClick={() => handleCopy(referralCode, "Referral code")}
                  >
                    <FiCopy /> Copy Code
                  </button>
                  <button
                    type="button"
                    className="refer-btn-outline"
                    onClick={() => handleCopy(inviteUrl, "Invite link")}
                  >
                    <FiCopy /> Copy Link
                  </button>
                  <button
                    type="button"
                    className="refer-btn-primary"
                    onClick={handleShare}
                  >
                    <FiShare2 /> Share Invite
                  </button>
                </div>
              </div>
            </div>

            <div className="refer-steps-grid">
              <div className="refer-step-card">
                <span className="refer-step-num">1</span>
                <h3>Share Your Link</h3>
                <p>Send your unique code or link to friends who haven't joined yet.</p>
              </div>
              <div className="refer-step-card">
                <span className="refer-step-num">2</span>
                <h3>Friend Gets ₹{settings.refereeRewardAmount ?? 100}</h3>
                <p>They receive an instant wallet bonus when registering with your code.</p>
              </div>
              <div className="refer-step-card">
                <span className="refer-step-num">3</span>
                <h3>You Earn ₹{settings.referrerRewardAmount ?? 200}</h3>
                <p>Credited automatically to your wallet after their qualifying first order.</p>
              </div>
            </div>

            <div className="refer-stats-grid">
              <div className="refer-stat-card">
                <span>Friends Invited</span>
                <strong>{stats.totalInvited || 0}</strong>
              </div>
              <div className="refer-stat-card">
                <span>Pending First Order</span>
                <strong>{stats.pendingCount || 0}</strong>
              </div>
              <div className="refer-stat-card">
                <span>Successful Referrals</span>
                <strong>{stats.rewardedCount || 0}</strong>
              </div>
              <div className="refer-stat-card highlight">
                <span>Total Wallet Earned</span>
                <strong>
                  ₹{Number(stats.totalEarned || 0).toLocaleString("en-IN")}
                </strong>
              </div>
            </div>

            <div className="refer-history-card">
              <h2>
                <FiUsers /> Invited Friends ({referrals.length})
              </h2>

              {referrals.length === 0 ? (
                <div className="refer-empty">
                  You haven't referred any friends yet. Share your code above to start earning!
                </div>
              ) : (
                <div className="refer-history-list">
                  {referrals.map((item) => (
                    <div className="refer-history-row" key={item._id}>
                      <div>
                        <strong>{item.friendName}</strong>
                        <span>
                          Joined{" "}
                          {item.createdAt
                            ? new Date(item.createdAt).toLocaleDateString("en-IN")
                            : ""}
                        </span>
                      </div>

                      <div className="refer-history-right">
                        {item.status === "rewarded" ? (
                          <span className="refer-badge rewarded">
                            <FiCheckCircle /> Rewarded ₹{item.referrerReward}
                          </span>
                        ) : (
                          <span className="refer-badge pending">
                            <FiClock /> Pending First Order
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <Footer />
    </div>
  );
};

export default ReferAndEarn;
