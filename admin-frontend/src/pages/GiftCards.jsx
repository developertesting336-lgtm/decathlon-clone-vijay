import React, { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import {
  MdCardGiftcard,
  MdAdd,
  MdSend,
  MdSearch,
  MdBlock,
  MdCheckCircle,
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
  const [sendEmailNow, setSendEmailNow] = useState(true);
  const [creating, setCreating] = useState(false);
  const [lastCreatedPin, setLastCreatedPin] = useState(null);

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
            background: "#0082c3",
            color: "#ffffff",
            border: "none",
            padding: "10px 16px",
            borderRadius: "8px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <MdAdd /> {showCreateForm ? "Close Form" : "Create Gift Card"}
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
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "12px",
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
                <th style={thStyle}>Delivery</th>
                <th style={thStyle}>Status</th>
                <th style={thStyle}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {cards.map((c) => (
                <tr key={c._id} style={{ borderTop: "1px solid #e2e8f0" }}>
                  <td style={tdStyle}>
                    <code style={{ color: "#0082c3", fontWeight: 700 }}>
                      {c.code}
                    </code>
                  </td>
                  <td style={tdStyle}>
                    <div>{c.recipientName || "—"}</div>
                    <small style={{ color: "#64748b" }}>
                      {c.recipientEmail || "No email"}
                    </small>
                  </td>
                  <td style={tdStyle}>
                    <strong>{formatPrice(c.balance)}</strong>
                    <div style={{ fontSize: "0.78rem", color: "#64748b" }}>
                      of {formatPrice(c.initialBalance)}
                    </div>
                  </td>
                  <td style={tdStyle}>{c.deliveryStatus}</td>
                  <td style={tdStyle}>{c.status}</td>
                  <td style={tdStyle}>
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                      {c.status === "active" && c.recipientEmail && (
                        <button
                          type="button"
                          onClick={() => handleResend(c._id)}
                          style={btnStyle("#e0f2fe", "#0369a1")}
                        >
                          <MdSend /> Resend
                        </button>
                      )}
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
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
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

export default GiftCards;
