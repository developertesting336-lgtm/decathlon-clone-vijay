import React, { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import {
  MdCardGiftcard,
  MdAdd,
  MdSend,
  MdSearch,
  MdBlock,
  MdCheckCircle,
  MdAccountBalanceWallet,
  MdCalendarToday,
  MdHistory,
  MdClose,
  MdMoreVert,
} from "react-icons/md";
import api from "../api/axios";

const formatPrice = (val) => `₹${Number(val || 0).toLocaleString("en-IN")}`;

const GiftCards = () => {
  const [cards, setCards] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    sent: 0,
    totalIssuedValue: 0,
    totalRemainingBalance: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [amount, setAmount] = useState(1000);
  const [recipientName, setRecipientName] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [senderName, setSenderName] = useState("Decathlon Team");
  const [personalMessage, setPersonalMessage] = useState("");
  const [theme, setTheme] = useState("classic");
  const [expiryDays, setExpiryDays] = useState(365);
  const [sendEmailNow, setSendEmailNow] = useState(true);
  const [creating, setCreating] = useState(false);
  const [lastCreatedPin, setLastCreatedPin] = useState(null);

  // Balance adjustment modal
  const [balanceModalCard, setBalanceModalCard] = useState(null);
  const [adjustAction, setAdjustAction] = useState("credit");
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustNote, setAdjustNote] = useState("");
  const [adjusting, setAdjusting] = useState(false);

  // Expiry update modal
  const [expiryModalCard, setExpiryModalCard] = useState(null);
  const [newExpiryDate, setNewExpiryDate] = useState("");
  const [updatingExpiry, setUpdatingExpiry] = useState(false);

  // Transactions modal
  const [txModalCard, setTxModalCard] = useState(null);

  // Kebab action menu
  const [openMenuId, setOpenMenuId] = useState(null);

  useEffect(() => {
    const closeMenu = () => setOpenMenuId(null);
    window.addEventListener("click", closeMenu);
    return () => window.removeEventListener("click", closeMenu);
  }, []);

  const fetchCards = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/gift-cards/admin/all", {
        params: { status: statusFilter, search },
      });
      setCards(res.data?.giftCards || []);
      if (res.data?.stats) {
        setStats(res.data.stats);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load gift cards");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCards();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchCards]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      setCreating(true);
      const res = await api.post("/gift-cards/admin/create", {
        amount: Number(amount),
        recipientName,
        recipientEmail,
        senderName,
        personalMessage,
        theme,
        expiryDays: Number(expiryDays) || 365,
        sendEmailNow,
      });
      setLastCreatedPin({
        code: res.data?.giftCard?.code,
        pin: res.data?.pin,
        emailSent: res.data?.emailSent,
      });
      toast.success(res.data?.message || "Gift card created!");
      setRecipientName("");
      setRecipientEmail("");
      setPersonalMessage("");
      fetchCards();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to create gift card");
    } finally {
      setCreating(false);
    }
  };

  const handleResend = async (id) => {
    try {
      const res = await api.post(`/gift-cards/${id}/send`);
      toast.success(
        res.data?.emailSent
          ? `Sent! New PIN: ${res.data.pin}`
          : `New PIN: ${res.data.pin} (Email failed)`
      );
      fetchCards();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send gift card");
    }
  };

  const handleToggleStatus = async (id, nextStatus) => {
    try {
      await api.patch(`/gift-cards/admin/${id}/status`, { status: nextStatus });
      toast.success(`Gift card marked ${nextStatus}`);
      fetchCards();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update status");
    }
  };

  const handleAdjustBalance = async (e) => {
    e.preventDefault();
    if (!balanceModalCard) return;
    try {
      setAdjusting(true);
      const res = await api.post(
        `/gift-cards/admin/${balanceModalCard._id}/adjust-balance`,
        {
          action: adjustAction,
          amount: Number(adjustAmount),
          note: adjustNote,
        }
      );
      toast.success(res.data?.message || "Balance updated");
      setBalanceModalCard(null);
      setAdjustAmount("");
      setAdjustNote("");
      fetchCards();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to adjust balance");
    } finally {
      setAdjusting(false);
    }
  };

  const handleUpdateExpiry = async (e) => {
    e.preventDefault();
    if (!expiryModalCard || !newExpiryDate) return;
    try {
      setUpdatingExpiry(true);
      await api.patch(`/gift-cards/admin/${expiryModalCard._id}/expiry`, {
        expiresAt: newExpiryDate,
      });
      toast.success("Expiry date updated");
      setExpiryModalCard(null);
      setNewExpiryDate("");
      fetchCards();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update expiry");
    } finally {
      setUpdatingExpiry(false);
    }
  };

  return (
    <div style={{ padding: "24px", maxWidth: "1200px", margin: "0 auto" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "20px",
        }}
      >
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: "1.5rem",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              color: "#0f172a",
            }}
          >
            <MdCardGiftcard color="#0082c3" /> Digital Gift Cards
          </h1>
          <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "0.9rem" }}>
            Create, issue, and send digital gift cards to customers.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateForm((prev) => !prev)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            background: showCreateForm ? "#f1f5f9" : "#0082c3",
            color: showCreateForm ? "#334155" : "#ffffff",
            border: showCreateForm ? "1px solid #cbd5e1" : "none",
            padding: "10px 16px",
            borderRadius: "8px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          {showCreateForm ? <MdClose /> : <MdAdd />}{" "}
          {showCreateForm ? "Close" : "Issue New Card"}
        </button>
      </div>

      {/* Stats */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: "12px",
          marginBottom: "20px",
        }}
      >
        <StatCard label="Total Cards" value={stats.total} />
        <StatCard label="Active Cards" value={stats.active} />
        <StatCard label="Emails Sent" value={stats.sent} />
        <StatCard
          label="Total Issued Value"
          value={formatPrice(stats.totalIssuedValue)}
        />
        <StatCard
          label="Active Balance"
          value={formatPrice(stats.totalRemainingBalance)}
        />
      </div>

      {lastCreatedPin && (
        <div
          style={{
            marginBottom: "18px",
            padding: "14px 16px",
            borderRadius: "10px",
            background: "#f0fdf4",
            border: "1px solid #86efac",
            color: "#166534",
          }}
        >
          <strong>Last Issued Card:</strong> Code{" "}
          <code>{lastCreatedPin.code}</code> • PIN{" "}
          <code>{lastCreatedPin.pin}</code>{" "}
          {lastCreatedPin.emailSent ? "(Emailed to recipient)" : "(Created)"}
        </div>
      )}

      {/* Create Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreate}
          style={{
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "12px",
            padding: "20px",
            marginBottom: "20px",
          }}
        >
          <h3 style={{ marginTop: 0 }}>Issue New Digital Gift Card</h3>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: "14px",
            }}
          >
            <div>
              <label style={labelStyle}>Amount (₹) *</label>
              <input
                type="number"
                min={100}
                max={50000}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                style={inputStyle}
                required
              />
            </div>
            <div>
              <label style={labelStyle}>Theme</label>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                style={inputStyle}
              >
                <option value="classic">Classic Blue</option>
                <option value="birthday">Birthday</option>
                <option value="sports">Sports Pro</option>
                <option value="festive">Festive Gold</option>
              </select>
            </div>
            <div>
              <label style={labelStyle}>Recipient Name</label>
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                style={inputStyle}
                placeholder="Customer name"
              />
            </div>
            <div>
              <label style={labelStyle}>Recipient Email</label>
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                style={inputStyle}
                placeholder="customer@example.com"
              />
            </div>
            <div>
              <label style={labelStyle}>Sender Name</label>
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Validity (Days)</label>
              <input
                type="number"
                min={1}
                max={3650}
                value={expiryDays}
                onChange={(e) => setExpiryDays(e.target.value)}
                style={inputStyle}
              />
            </div>
          </div>

          <div style={{ marginTop: "12px" }}>
            <label style={labelStyle}>Personal Message</label>
            <textarea
              rows={2}
              maxLength={300}
              value={personalMessage}
              onChange={(e) => setPersonalMessage(e.target.value)}
              style={inputStyle}
              placeholder="Enjoy your Decathlon Digital Gift Card!"
            />
          </div>

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginTop: "10px",
              fontSize: "0.9rem",
            }}
          >
            <input
              type="checkbox"
              checked={sendEmailNow}
              onChange={(e) => setSendEmailNow(e.target.checked)}
            />
            Send email immediately if recipient email is provided
          </label>

          <button
            type="submit"
            disabled={creating}
            style={{
              marginTop: "14px",
              background: "#0082c3",
              color: "#ffffff",
              border: "none",
              padding: "10px 18px",
              borderRadius: "8px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {creating ? "Creating..." : "Create & Issue Gift Card"}
          </button>
        </form>
      )}

      {/* Search & Filter */}
      <div
        style={{
          display: "flex",
          gap: "12px",
          flexWrap: "wrap",
          marginBottom: "16px",
          background: "#ffffff",
          padding: "12px",
          borderRadius: "10px",
          border: "1px solid #e2e8f0",
        }}
      >
        <div style={{ position: "relative", flex: "1 1 260px" }}>
          <MdSearch
            style={{
              position: "absolute",
              left: "10px",
              top: "50%",
              transform: "translateY(-50%)",
              color: "#64748b",
            }}
          />
          <input
            type="text"
            placeholder="Search by code, recipient email, or name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ ...inputStyle, paddingLeft: "34px" }}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{ ...inputStyle, width: "auto" }}
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="redeemed">Redeemed</option>
          <option value="expired">Expired</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {/* Table */}
      <div
        style={{
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "10px",
          overflowX: "auto",
        }}
      >
        {loading ? (
          <div style={{ padding: "28px", textAlign: "center", color: "#64748b" }}>
            Loading gift cards...
          </div>
        ) : cards.length === 0 ? (
          <div style={{ padding: "28px", textAlign: "center", color: "#64748b" }}>
            No gift cards found.
          </div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#f8fafc", textAlign: "left" }}>
                <th style={thStyle}>Code</th>
                <th style={thStyle}>Recipient</th>
                <th style={thStyle}>Balance</th>
                <th style={thStyle}>Expiry</th>
                <th style={thStyle}>Delivery</th>
                <th style={thStyle}>Status</th>
                <th style={thStyle}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {cards.map((c) => (
                <tr key={c._id} style={{ borderTop: "1px solid #e2e8f0" }}>
                  <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                    <code
                      style={{
                        color: "#0082c3",
                        fontWeight: 700,
                        fontSize: "0.84rem",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {c.code}
                    </code>
                  </td>
                  <td style={tdStyle}>
                    <div style={{ fontWeight: 600, color: "#0f172a" }}>
                      {c.recipientName || "—"}
                    </div>
                    <div style={{ fontSize: "0.76rem", color: "#64748b" }}>
                      {c.recipientEmail || "No email"}
                    </div>
                  </td>
                  <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                    <strong>{formatPrice(c.balance)}</strong>
                    <div style={{ fontSize: "0.76rem", color: "#64748b" }}>
                      of {formatPrice(c.initialBalance)}
                    </div>
                  </td>
                  <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                    {c.expiresAt
                      ? new Date(c.expiresAt).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })
                      : "—"}
                  </td>
                  <td style={tdStyle}>
                    <span
                      style={pillBadgeStyle(
                        c.deliveryStatus === "sent" ? "#e0f2fe" : "#f1f5f9",
                        c.deliveryStatus === "sent" ? "#0369a1" : "#475569"
                      )}
                    >
                      {c.deliveryStatus}
                    </span>
                  </td>
                  <td style={tdStyle}>
                    <span
                      style={pillBadgeStyle(
                        c.status === "active"
                          ? "#dcfce7"
                          : c.status === "cancelled" || c.status === "expired"
                          ? "#fee2e2"
                          : "#f1f5f9",
                        c.status === "active"
                          ? "#15803d"
                          : c.status === "cancelled" || c.status === "expired"
                          ? "#b91c1c"
                          : "#475569"
                      )}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        position: "relative",
                      }}
                    >
                      {c.status === "active" ? (
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(c._id, "cancelled")}
                          style={btnStyle("#fee2e2", "#b91c1c")}
                        >
                          <MdBlock /> Cancel
                        </button>
                      ) : c.status === "cancelled" ? (
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(c._id, "active")}
                          style={btnStyle("#dcfce7", "#15803d")}
                        >
                          <MdCheckCircle /> Activate
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setTxModalCard(c)}
                          style={btnStyle("#f1f5f9", "#334155")}
                        >
                          <MdHistory /> View
                        </button>
                      )}

                      <button
                        type="button"
                        aria-label="More gift card actions"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId((prev) =>
                            prev === c._id ? null : c._id
                          );
                        }}
                        style={{
                          ...btnStyle("#f8fafc", "#334155"),
                          border: "1px solid #cbd5e1",
                          padding: "5px 7px",
                        }}
                      >
                        <MdMoreVert size={16} />
                      </button>

                      {openMenuId === c._id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={kebabMenuStyle}
                        >
                          <button
                            type="button"
                            style={kebabItemStyle}
                            onClick={() => {
                              setOpenMenuId(null);
                              setBalanceModalCard(c);
                              setAdjustAction("credit");
                              setAdjustAmount("");
                              setAdjustNote("");
                            }}
                          >
                            <MdAccountBalanceWallet /> Adjust Balance
                          </button>
                          <button
                            type="button"
                            style={kebabItemStyle}
                            onClick={() => {
                              setOpenMenuId(null);
                              setExpiryModalCard(c);
                              setNewExpiryDate(
                                c.expiresAt
                                  ? new Date(c.expiresAt)
                                      .toISOString()
                                      .slice(0, 10)
                                  : ""
                              );
                            }}
                          >
                            <MdCalendarToday /> Update Expiry
                          </button>
                          <button
                            type="button"
                            style={kebabItemStyle}
                            onClick={() => {
                              setOpenMenuId(null);
                              setTxModalCard(c);
                            }}
                          >
                            <MdHistory /> History ({c.transactions?.length || 0})
                          </button>
                          {c.status === "active" && c.recipientEmail && (
                            <button
                              type="button"
                              style={{ ...kebabItemStyle, color: "#0369a1" }}
                              onClick={() => {
                                setOpenMenuId(null);
                                handleResend(c._id);
                              }}
                            >
                              <MdSend /> Resend Email &amp; PIN
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Adjust Balance Modal */}
      {balanceModalCard && (
        <div style={modalBackdropStyle}>
          <form onSubmit={handleAdjustBalance} style={modalCardStyle}>
            <h3 style={{ marginTop: 0 }}>
              Adjust Balance — {balanceModalCard.code}
            </h3>
            <p style={{ color: "#64748b", fontSize: "0.88rem" }}>
              Current Balance: <strong>{formatPrice(balanceModalCard.balance)}</strong>
            </p>
            <label style={labelStyle}>Action</label>
            <select
              value={adjustAction}
              onChange={(e) => setAdjustAction(e.target.value)}
              style={inputStyle}
            >
              <option value="credit">Credit (Add Balance)</option>
              <option value="debit">Debit (Deduct Balance)</option>
            </select>
            <label style={{ ...labelStyle, marginTop: "10px" }}>Amount (₹)</label>
            <input
              type="number"
              min={1}
              value={adjustAmount}
              onChange={(e) => setAdjustAmount(e.target.value)}
              style={inputStyle}
              required
            />
            <label style={{ ...labelStyle, marginTop: "10px" }}>Reason / Note</label>
            <input
              type="text"
              value={adjustNote}
              onChange={(e) => setAdjustNote(e.target.value)}
              style={inputStyle}
              placeholder="e.g. Support goodwill credit"
            />
            <div style={modalActionsStyle}>
              <button
                type="button"
                onClick={() => setBalanceModalCard(null)}
                style={btnStyle("#e2e8f0", "#334155")}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adjusting}
                style={btnStyle("#0082c3", "#ffffff")}
              >
                {adjusting ? "Saving..." : "Save Adjustment"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Update Expiry Modal */}
      {expiryModalCard && (
        <div style={modalBackdropStyle}>
          <form onSubmit={handleUpdateExpiry} style={modalCardStyle}>
            <h3 style={{ marginTop: 0 }}>
              Update Expiry — {expiryModalCard.code}
            </h3>
            <label style={labelStyle}>New Expiry Date</label>
            <input
              type="date"
              value={newExpiryDate}
              onChange={(e) => setNewExpiryDate(e.target.value)}
              style={inputStyle}
              required
            />
            <div style={modalActionsStyle}>
              <button
                type="button"
                onClick={() => setExpiryModalCard(null)}
                style={btnStyle("#e2e8f0", "#334155")}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updatingExpiry}
                style={btnStyle("#0082c3", "#ffffff")}
              >
                {updatingExpiry ? "Updating..." : "Update Expiry"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Transaction History Modal */}
      {txModalCard && (
        <div style={modalBackdropStyle}>
          <div style={{ ...modalCardStyle, maxWidth: "560px" }}>
            <h3 style={{ marginTop: 0 }}>
              Transaction History — {txModalCard.code}
            </h3>
            <div style={{ maxHeight: "320px", overflowY: "auto" }}>
              {!txModalCard.transactions ||
              txModalCard.transactions.length === 0 ? (
                <p style={{ color: "#64748b" }}>No transactions recorded.</p>
              ) : (
                [...txModalCard.transactions]
                  .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
                  .map((tx, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "10px 0",
                        borderBottom: "1px solid #e2e8f0",
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600, color: "#0f172a" }}>
                          {tx.note || tx.type}
                        </div>
                        <small style={{ color: "#64748b" }}>
                          {new Date(tx.createdAt).toLocaleString("en-IN")}
                        </small>
                      </div>
                      <strong
                        style={{
                          color: tx.type === "credit" ? "#16a34a" : "#dc2626",
                        }}
                      >
                        {tx.type === "credit" ? "+" : "-"}
                        {formatPrice(tx.amount)}
                      </strong>
                    </div>
                  ))
              )}
            </div>
            <div style={modalActionsStyle}>
              <button
                type="button"
                onClick={() => setTxModalCard(null)}
                style={btnStyle("#0082c3", "#ffffff")}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const StatCard = ({ label, value }) => (
  <div
    style={{
      background: "#ffffff",
      border: "1px solid #e2e8f0",
      borderRadius: "10px",
      padding: "14px 16px",
    }}
  >
    <div style={{ fontSize: "0.8rem", color: "#64748b" }}>{label}</div>
    <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "#0f172a" }}>
      {value}
    </div>
  </div>
);

const labelStyle = {
  display: "block",
  fontSize: "0.82rem",
  fontWeight: 600,
  color: "#334155",
  marginBottom: "5px",
};

const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "8px 10px",
  borderRadius: "8px",
  border: "1px solid #cbd5e1",
  fontFamily: "inherit",
};

const thStyle = {
  padding: "12px 14px",
  fontSize: "0.82rem",
  color: "#475569",
};

const tdStyle = {
  padding: "12px 14px",
  fontSize: "0.9rem",
  color: "#0f172a",
};

const btnStyle = (bg, color) => ({
  display: "inline-flex",
  alignItems: "center",
  gap: "4px",
  background: bg,
  color,
  border: "none",
  padding: "5px 10px",
  borderRadius: "6px",
  fontSize: "0.8rem",
  fontWeight: 600,
  cursor: "pointer",
});

const pillBadgeStyle = (bg, color) => ({
  display: "inline-block",
  background: bg,
  color,
  padding: "3px 10px",
  borderRadius: "999px",
  fontSize: "0.76rem",
  fontWeight: 700,
  textTransform: "lowercase",
});

const kebabMenuStyle = {
  position: "absolute",
  right: 0,
  top: "100%",
  marginTop: "4px",
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: "8px",
  boxShadow: "0 10px 24px rgba(15, 23, 42, 0.14)",
  minWidth: "180px",
  zIndex: 50,
  padding: "4px",
  display: "flex",
  flexDirection: "column",
};

const kebabItemStyle = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  width: "100%",
  background: "transparent",
  border: "none",
  padding: "8px 10px",
  borderRadius: "6px",
  fontSize: "0.83rem",
  fontWeight: 600,
  color: "#0f172a",
  cursor: "pointer",
  textAlign: "left",
};

const modalBackdropStyle = {
  position: "fixed",
  inset: 0,
  background: "rgba(15, 23, 42, 0.55)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "16px",
  zIndex: 9999,
};

const modalCardStyle = {
  width: "100%",
  maxWidth: "440px",
  background: "#ffffff",
  borderRadius: "12px",
  padding: "20px",
  boxShadow: "0 20px 40px rgba(15, 23, 42, 0.2)",
};

const modalActionsStyle = {
  display: "flex",
  justifyContent: "flex-end",
  gap: "8px",
  marginTop: "16px",
};

export default GiftCards;
