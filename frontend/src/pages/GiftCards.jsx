import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  FiGift,
  FiSend,
  FiCreditCard,
  FiCheckCircle,
  FiRefreshCw,
  FiCopy,
  FiSearch,
} from "react-icons/fi";
import toast from "react-hot-toast";
import api, { isTokenExpired } from "../api/axios";
import Navbar from "../components/Navbar";
import CategoryNav from "../components/pageSections/CategoryNav/CategoryNav";
import Footer from "../components/pageSections/Footer/Footer";
import "../styles/GiftCards.css";

const PRESET_AMOUNTS = [500, 1000, 2000, 5000];

const THEMES = [
  { id: "classic", label: "Classic Blue", bg: "linear-gradient(135deg, #0082c3, #004e7c)" },
  { id: "birthday", label: "Birthday", bg: "linear-gradient(135deg, #ec4899, #9333ea)" },
  { id: "sports", label: "Sports Pro", bg: "linear-gradient(135deg, #059669, #0f766e)" },
  { id: "festive", label: "Festive Gold", bg: "linear-gradient(135deg, #d97706, #b45309)" },
];

const formatPrice = (val) => `₹${Number(val || 0).toLocaleString("en-IN")}`;

const formatDate = (dateStr) => {
  if (!dateStr) return "N/A";
  try {
    return new Date(dateStr).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "N/A";
  }
};

const GiftCards = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("buy"); // 'buy' | 'balance' | 'my-cards'

  // Purchase form state
  const [amount, setAmount] = useState(1000);
  const [theme, setTheme] = useState("classic");
  const [recipientName, setRecipientName] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [senderName, setSenderName] = useState("");
  const [personalMessage, setPersonalMessage] = useState("");
  const [sendImmediately, setSendImmediately] = useState(true);
  const [purchasing, setPurchasing] = useState(false);
  const [createdResult, setCreatedResult] = useState(null);

  // Check balance state
  const [checkCode, setCheckCode] = useState("");
  const [checkPin, setCheckPin] = useState("");
  const [checkingBalance, setCheckingBalance] = useState(false);
  const [balanceResult, setBalanceResult] = useState(null);

  // My cards state
  const [myCards, setMyCards] = useState([]);
  const [loadingCards, setLoadingCards] = useState(false);
  const [resendingId, setResendingId] = useState(null);
  const [expandedTxCardId, setExpandedTxCardId] = useState(null);

  const token = localStorage.getItem("token");
  const isLoggedIn = Boolean(token && !isTokenExpired(token));

  useEffect(() => {
    try {
      const rawUser = localStorage.getItem("user");
      if (rawUser) {
        const u = JSON.parse(rawUser);
        if (u?.name && !senderName) {
          setSenderName(u.name);
        }
      }
    } catch {
      // ignore
    }
  }, [senderName]);

  const fetchMyCards = useCallback(async () => {
    if (!isLoggedIn) return;
    try {
      setLoadingCards(true);
      const res = await api.get("/gift-cards/my-cards");
      setMyCards(res.data?.giftCards || []);
    } catch (err) {
      console.error("Failed to fetch gift cards:", err);
    } finally {
      setLoadingCards(false);
    }
  }, [isLoggedIn]);

  useEffect(() => {
    if (activeTab === "my-cards" && isLoggedIn) {
      fetchMyCards();
    }
  }, [activeTab, isLoggedIn, fetchMyCards]);

  const selectedThemeObj = THEMES.find((t) => t.id === theme) || THEMES[0];

  const handlePurchase = async (e) => {
    e.preventDefault();
    if (!isLoggedIn) {
      toast.error("Please login to purchase a digital gift card");
      navigate("/login");
      return;
    }

    const numAmt = Number(amount);
    if (Number.isNaN(numAmt) || numAmt < 100 || numAmt > 50000) {
      toast.error("Amount must be between ₹100 and ₹50,000");
      return;
    }

    try {
      setPurchasing(true);
      const res = await api.post("/gift-cards/purchase", {
        amount: numAmt,
        recipientName,
        recipientEmail,
        senderName,
        personalMessage,
        theme,
        paymentMethod: "DEMO",
        sendImmediately,
      });

      setCreatedResult(res.data);
      if (res.data?.emailSent) {
        toast.success("Digital gift card purchased and sent!");
      } else if (res.data?.emailWarning) {
        toast.success("Gift card created! (Share code & PIN manually)");
      } else {
        toast.success("Digital gift card created!");
      }
      fetchMyCards();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to purchase gift card");
    } finally {
      setPurchasing(false);
    }
  };

  const handleCheckBalance = async (e) => {
    e.preventDefault();
    try {
      setCheckingBalance(true);
      setBalanceResult(null);
      const res = await api.post("/gift-cards/check-balance", {
        code: checkCode,
        pin: checkPin,
      });
      setBalanceResult(res.data);
    } catch (err) {
      toast.error(err.response?.data?.message || "Invalid code or PIN");
    } finally {
      setCheckingBalance(false);
    }
  };

  const handleResend = async (cardId) => {
    try {
      setResendingId(cardId);
      const res = await api.post(`/gift-cards/${cardId}/send`);
      if (res.data?.emailSent) {
        toast.success(`Gift card emailed! New PIN: ${res.data.pin}`);
      } else {
        toast.success(`New PIN generated: ${res.data.pin} (Email failed)`);
      }
      fetchMyCards();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send gift card");
    } finally {
      setResendingId(null);
    }
  };

  const copyText = (text, label) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied`);
  };

  return (
    <div className="giftcards-page">
      <Navbar />
      <CategoryNav />

      <div className="gc-container">
        <div className="gc-hero">
          <div>
            <h1>
              <FiGift /> Decathlon Digital Gift Cards
            </h1>
            <p>
              Create, purchase, and send personalized digital gift cards
              instantly via email.
            </p>
          </div>
          <div className="gc-tabs">
            <button
              type="button"
              className={`gc-tab ${activeTab === "buy" ? "active" : ""}`}
              onClick={() => setActiveTab("buy")}
            >
              <FiSend /> Buy &amp; Send
            </button>
            <button
              type="button"
              className={`gc-tab ${activeTab === "balance" ? "active" : ""}`}
              onClick={() => setActiveTab("balance")}
            >
              <FiSearch /> Check Balance
            </button>
            <button
              type="button"
              className={`gc-tab ${activeTab === "my-cards" ? "active" : ""}`}
              onClick={() => setActiveTab("my-cards")}
            >
              <FiCreditCard /> My Gift Cards
            </button>
          </div>
        </div>

        {/* TAB 1: BUY & SEND */}
        {activeTab === "buy" && (
          <div className="gc-buy-grid">
            {/* Live Card Preview */}
            <div className="gc-preview-panel">
              <div
                className="gc-visual-card"
                style={{ background: selectedThemeObj.bg }}
              >
                <div className="gc-card-top">
                  <span className="gc-brand">DECATHLON CLONE</span>
                  <span className="gc-type-pill">DIGITAL GIFT CARD</span>
                </div>
                <div className="gc-card-amount">{formatPrice(amount)}</div>
                <div className="gc-card-bottom">
                  <div>
                    <small>FOR</small>
                    <div>{recipientName || "Your Recipient"}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <small>FROM</small>
                    <div>{senderName || "You"}</div>
                  </div>
                </div>
                {personalMessage && (
                  <p className="gc-card-msg">"{personalMessage}"</p>
                )}
              </div>

              {createdResult?.giftCard && (
                <div className="gc-success-box">
                  <div className="gc-success-title">
                    <FiCheckCircle /> Gift Card Ready!
                  </div>
                  <div className="gc-cred-row">
                    <span>Code:</span>
                    <strong>{createdResult.giftCard.code}</strong>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(createdResult.giftCard.code, "Card code")
                      }
                    >
                      <FiCopy />
                    </button>
                  </div>
                  <div className="gc-cred-row">
                    <span>4-Digit PIN:</span>
                    <strong>{createdResult.pin}</strong>
                    <button
                      type="button"
                      onClick={() => copyText(createdResult.pin, "PIN")}
                    >
                      <FiCopy />
                    </button>
                  </div>
                  <p className="gc-success-note">
                    {createdResult.emailSent
                      ? `Emailed to ${createdResult.giftCard.recipientEmail}`
                      : `Recipient: ${createdResult.giftCard.recipientEmail} (Share code & PIN directly)`}
                  </p>
                </div>
              )}
            </div>

            {/* Purchase Form */}
            <form className="gc-form-card" onSubmit={handlePurchase}>
              <h3>Customize &amp; Send</h3>

              <label className="gc-label">Select Amount</label>
              <div className="gc-amount-pills">
                {PRESET_AMOUNTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`gc-amount-pill ${
                      Number(amount) === preset ? "active" : ""
                    }`}
                    onClick={() => setAmount(preset)}
                  >
                    {formatPrice(preset)}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={100}
                max={50000}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="gc-input"
                placeholder="Or enter custom amount (₹100 - ₹50,000)"
                required
              />

              <label className="gc-label">Card Theme</label>
              <div className="gc-theme-row">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`gc-theme-btn ${theme === t.id ? "active" : ""}`}
                    onClick={() => setTheme(t.id)}
                  >
                    <span
                      className="gc-theme-swatch"
                      style={{ background: t.bg }}
                    />
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="gc-row-2">
                <div>
                  <label className="gc-label">Recipient Name</label>
                  <input
                    type="text"
                    className="gc-input"
                    placeholder="e.g. Aarav Sharma"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="gc-label">Recipient Email *</label>
                  <input
                    type="email"
                    className="gc-input"
                    placeholder="recipient@example.com"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    required
                  />
                </div>
              </div>

              <label className="gc-label">Your Name</label>
              <input
                type="text"
                className="gc-input"
                placeholder="Your name"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
              />

              <label className="gc-label">Personal Message (Optional)</label>
              <textarea
                rows={3}
                maxLength={300}
                className="gc-input"
                placeholder="Happy Birthday! Pick your favorite sports gear..."
                value={personalMessage}
                onChange={(e) => setPersonalMessage(e.target.value)}
              />

              <label className="gc-checkbox">
                <input
                  type="checkbox"
                  checked={sendImmediately}
                  onChange={(e) => setSendImmediately(e.target.checked)}
                />
                <span>Send digital gift card email immediately after purchase</span>
              </label>

              <button
                type="submit"
                className="gc-submit-btn"
                disabled={purchasing}
              >
                <FiSend />{" "}
                {purchasing
                  ? "Processing..."
                  : `Buy & Send (${formatPrice(amount)})`}
              </button>
            </form>
          </div>
        )}

        {/* TAB 2: CHECK BALANCE */}
        {activeTab === "balance" && (
          <div className="gc-center-card">
            <h3>Check Gift Card Balance</h3>
            <p className="gc-muted">
              Enter your 16-character Gift Card Code and 4-digit PIN.
            </p>
            <form onSubmit={handleCheckBalance}>
              <label className="gc-label">Gift Card Code</label>
              <input
                type="text"
                className="gc-input"
                placeholder="DCLG-XXXX-XXXX-XXXX"
                value={checkCode}
                onChange={(e) => setCheckCode(e.target.value)}
                required
              />
              <label className="gc-label">4-Digit PIN</label>
              <input
                type="password"
                maxLength={4}
                className="gc-input"
                placeholder="****"
                value={checkPin}
                onChange={(e) => setCheckPin(e.target.value)}
                required
              />
              <button
                type="submit"
                className="gc-submit-btn"
                disabled={checkingBalance}
              >
                {checkingBalance ? "Checking..." : "Check Balance"}
              </button>
            </form>

            {balanceResult && (
              <div className="gc-balance-result">
                <div className="gc-balance-amount">
                  {formatPrice(balanceResult.balance)}
                </div>
                <div>
                  Status: <strong>{balanceResult.status.toUpperCase()}</strong> •
                  Initial: {formatPrice(balanceResult.initialBalance)}
                </div>
                <div className="gc-muted">
                  Valid until {formatDate(balanceResult.expiresAt)}
                </div>

                {balanceResult.transactions?.length > 0 && (
                  <div className="gc-tx-list" style={{ marginTop: "14px", textAlign: "left" }}>
                    <div className="gc-tx-heading">Recent Transactions</div>
                    {balanceResult.transactions.map((tx, idx) => (
                      <div key={idx} className="gc-tx-row">
                        <div>
                          <div className="gc-tx-note">{tx.note || tx.type}</div>
                          <small className="gc-muted">{formatDate(tx.createdAt)}</small>
                        </div>
                        <strong className={tx.type === "credit" ? "gc-tx-credit" : "gc-tx-debit"}>
                          {tx.type === "credit" ? "+" : "-"}
                          {formatPrice(tx.amount)}
                        </strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: MY GIFT CARDS */}
        {activeTab === "my-cards" && (
          <div className="gc-mycards-wrap">
            {!isLoggedIn ? (
              <div className="gc-center-card">
                <p>Please login to view your purchased and received gift cards.</p>
                <button
                  type="button"
                  className="gc-submit-btn"
                  onClick={() => navigate("/login")}
                >
                  Login
                </button>
              </div>
            ) : loadingCards ? (
              <div className="gc-center-card">Loading your gift cards...</div>
            ) : myCards.length === 0 ? (
              <div className="gc-center-card">
                No gift cards yet. Purchase one to gift sports gear to friends!
              </div>
            ) : (
              <div className="gc-cards-grid">
                {myCards.map((card) => (
                  <div key={card._id} className="gc-list-card">
                    <div className="gc-list-top">
                      <strong className="gc-code-mono">{card.code}</strong>
                      <span className={`gc-status-pill ${card.status}`}>
                        {card.status}
                      </span>
                    </div>
                    <div className="gc-list-balance">
                      Balance: {formatPrice(card.balance)}{" "}
                      <span className="gc-muted">
                        / {formatPrice(card.initialBalance)}
                      </span>
                    </div>
                    <div className="gc-list-meta">
                      <div>To: {card.recipientEmail || "Self"}</div>
                      <div>
                        Delivery: <strong>{card.deliveryStatus}</strong> •
                        Expires: {formatDate(card.expiresAt)}
                      </div>
                    </div>
                    {card.status === "active" && card.recipientEmail && (
                      <button
                        type="button"
                        className="gc-resend-btn"
                        disabled={resendingId === card._id}
                        onClick={() => handleResend(card._id)}
                      >
                        <FiRefreshCw />{" "}
                        {resendingId === card._id
                          ? "Sending..."
                          : "Resend Email & New PIN"}
                      </button>
                    )}

                    <button
                      type="button"
                      className="gc-tx-toggle-btn"
                      onClick={() =>
                        setExpandedTxCardId((prev) =>
                          prev === card._id ? null : card._id
                        )
                      }
                    >
                      {expandedTxCardId === card._id
                        ? "Hide Transaction History"
                        : `Transaction History (${card.transactions?.length || 0})`}
                    </button>

                    {expandedTxCardId === card._id && (
                      <div className="gc-tx-list">
                        {!card.transactions || card.transactions.length === 0 ? (
                          <div className="gc-muted">No transactions yet.</div>
                        ) : (
                          [...card.transactions]
                            .sort(
                              (a, b) =>
                                new Date(b.createdAt) - new Date(a.createdAt)
                            )
                            .map((tx, idx) => (
                              <div key={idx} className="gc-tx-row">
                                <div>
                                  <div className="gc-tx-note">
                                    {tx.note || tx.type}
                                  </div>
                                  <small className="gc-muted">
                                    {formatDate(tx.createdAt)}
                                  </small>
                                </div>
                                <strong
                                  className={
                                    tx.type === "credit"
                                      ? "gc-tx-credit"
                                      : "gc-tx-debit"
                                  }
                                >
                                  {tx.type === "credit" ? "+" : "-"}
                                  {formatPrice(tx.amount)}
                                </strong>
                              </div>
                            ))
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <Footer />
    </div>
  );
};

export default GiftCards;
