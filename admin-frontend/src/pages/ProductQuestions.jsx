import React, { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import {
  MdQuestionAnswer,
  MdSearch,
  MdCheckCircle,
  MdVisibilityOff,
  MdVisibility,
  MdDelete,
  MdSend,
  MdVerified,
} from "react-icons/md";
import api from "../api/axios";

const ProductQuestions = () => {
  const [questions, setQuestions] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    unanswered: 0,
    approved: 0,
    hidden: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [answeredFilter, setAnsweredFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [replyTargetId, setReplyTargetId] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [submittingReply, setSubmittingReply] = useState(false);

  const fetchQuestions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/product-questions/admin/all", {
        params: {
          status: statusFilter,
          answered: answeredFilter,
          search,
        },
      });
      setQuestions(res.data?.questions || []);
      if (res.data?.stats) {
        setStats(res.data.stats);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load product Q&A");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, answeredFilter, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchQuestions();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchQuestions]);

  const handleStaffReply = async (e, questionId) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (trimmed.length < 2) {
      toast.error("Please enter a valid staff answer");
      return;
    }

    try {
      setSubmittingReply(true);
      await api.post(`/product-questions/${questionId}/answer`, {
        answer: trimmed,
      });
      toast.success("Staff answer posted");
      setReplyTargetId(null);
      setReplyText("");
      fetchQuestions();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to post staff answer");
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleModerate = async (questionId, nextStatus) => {
    try {
      await api.patch(`/product-questions/${questionId}/moderate`, {
        moderationStatus: nextStatus,
      });
      toast.success(`Question ${nextStatus}`);
      fetchQuestions();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update status");
    }
  };

  const handleDelete = async (questionId) => {
    if (!window.confirm("Delete this question permanently?")) return;
    try {
      await api.delete(`/product-questions/${questionId}`);
      toast.success("Question deleted");
      fetchQuestions();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete question");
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
            <MdQuestionAnswer color="#0082c3" /> Product Q&amp;A Management
          </h1>
          <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "0.9rem" }}>
            Answer customer product questions as Decathlon Staff and moderate Q&amp;A.
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <span style={statBadgeStyle("#e0f2fe", "#0369a1")}>
            Total: {stats.total}
          </span>
          <span style={statBadgeStyle("#fef3c7", "#92400e")}>
            Unanswered: {stats.unanswered}
          </span>
          <span style={statBadgeStyle("#dcfce7", "#166534")}>
            Approved: {stats.approved}
          </span>
          <span style={statBadgeStyle("#fee2e2", "#991b1b")}>
            Hidden: {stats.hidden}
          </span>
        </div>
      </div>

      {/* Filters */}
      <div
        style={{
          display: "flex",
          gap: "12px",
          flexWrap: "wrap",
          marginBottom: "20px",
          background: "#ffffff",
          padding: "14px",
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
            placeholder="Search by question, product, or customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: "8px 12px 8px 34px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
            }}
          />
        </div>

        <select
          value={answeredFilter}
          onChange={(e) => setAnsweredFilter(e.target.value)}
          style={selectStyle}
        >
          <option value="all">All Questions</option>
          <option value="unanswered">Unanswered Only</option>
          <option value="answered">Answered Only</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={selectStyle}
        >
          <option value="all">All Statuses</option>
          <option value="approved">Approved</option>
          <option value="hidden">Hidden</option>
        </select>
      </div>

      {/* Questions List */}
      {loading ? (
        <div style={{ padding: "32px", textAlign: "center", color: "#64748b" }}>
          Loading questions...
        </div>
      ) : questions.length === 0 ? (
        <div
          style={{
            padding: "32px",
            textAlign: "center",
            color: "#64748b",
            background: "#fff",
            borderRadius: "10px",
            border: "1px solid #e2e8f0",
          }}
        >
          No product questions found.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {questions.map((q) => {
            const isHidden = q.moderationStatus === "hidden";
            return (
              <div
                key={q._id}
                style={{
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "10px",
                  padding: "16px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: "12px",
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        fontSize: "0.82rem",
                        color: "#0082c3",
                        fontWeight: 600,
                        marginBottom: "4px",
                      }}
                    >
                      Product: {q.product?.name || "Unknown Product"}
                    </div>
                    <div
                      style={{
                        fontSize: "1rem",
                        fontWeight: 600,
                        color: "#0f172a",
                        marginBottom: "6px",
                      }}
                    >
                      Q: {q.question}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        flexWrap: "wrap",
                        fontSize: "0.82rem",
                        color: "#64748b",
                      }}
                    >
                      <span>By {q.user?.name || "Customer"}</span>
                      {q.isVerifiedBuyer && (
                        <span style={statBadgeStyle("#dcfce7", "#15803d")}>
                          <MdVerified /> Verified Buyer
                        </span>
                      )}
                      <span
                        style={statBadgeStyle(
                          isHidden ? "#fee2e2" : "#dcfce7",
                          isHidden ? "#991b1b" : "#166534"
                        )}
                      >
                        {isHidden ? "Hidden" : "Approved"}
                      </span>
                      <span>
                        {new Date(q.createdAt).toLocaleDateString("en-IN")}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTargetId((prev) =>
                          prev === q._id ? null : q._id
                        );
                        setReplyText("");
                      }}
                      style={actionBtnStyle("#0082c3", "#ffffff")}
                    >
                      <MdSend /> Answer as Staff
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleModerate(q._id, isHidden ? "approved" : "hidden")
                      }
                      style={actionBtnStyle("#f1f5f9", "#334155")}
                    >
                      {isHidden ? <MdVisibility /> : <MdVisibilityOff />}{" "}
                      {isHidden ? "Approve" : "Hide"}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(q._id)}
                      style={actionBtnStyle("#fee2e2", "#b91c1c")}
                    >
                      <MdDelete /> Delete
                    </button>
                  </div>
                </div>

                {/* Existing Answers */}
                {(q.answers || []).length > 0 && (
                  <div
                    style={{
                      marginTop: "12px",
                      paddingLeft: "14px",
                      borderLeft: "3px solid #e2e8f0",
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                    }}
                  >
                    {q.answers.map((ans) => (
                      <div
                        key={ans._id}
                        style={{
                          background: ans.isStaff ? "#f0f9ff" : "#f8fafc",
                          border: `1px solid ${
                            ans.isStaff ? "#bae6fd" : "#e2e8f0"
                          }`,
                          borderRadius: "8px",
                          padding: "10px 12px",
                        }}
                      >
                        <div style={{ fontSize: "0.92rem", color: "#0f172a" }}>
                          A: {ans.answer}
                        </div>
                        <div
                          style={{
                            marginTop: "4px",
                            display: "flex",
                            gap: "8px",
                            alignItems: "center",
                            fontSize: "0.78rem",
                            color: "#64748b",
                          }}
                        >
                          <strong>{ans.user?.name || "User"}</strong>
                          {ans.isStaff && (
                            <span style={statBadgeStyle("#e0f2fe", "#0369a1")}>
                              <MdCheckCircle /> Decathlon{" "}
                              {ans.staffRole || "Staff"}
                            </span>
                          )}
                          {!ans.isStaff && ans.isVerifiedBuyer && (
                            <span style={statBadgeStyle("#dcfce7", "#15803d")}>
                              Verified Buyer
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Staff Reply Box */}
                {replyTargetId === q._id && (
                  <form
                    onSubmit={(e) => handleStaffReply(e, q._id)}
                    style={{
                      marginTop: "12px",
                      background: "#f8fafc",
                      padding: "12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                    }}
                  >
                    <textarea
                      rows={3}
                      maxLength={1000}
                      placeholder="Write an official Decathlon Staff answer..."
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        padding: "8px 10px",
                        borderRadius: "6px",
                        border: "1px solid #cbd5e1",
                        fontFamily: "inherit",
                      }}
                      required
                    />
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "flex-end",
                        gap: "8px",
                        marginTop: "8px",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setReplyTargetId(null)}
                        style={actionBtnStyle("#e2e8f0", "#334155")}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={submittingReply}
                        style={actionBtnStyle("#0082c3", "#ffffff")}
                      >
                        {submittingReply ? "Posting..." : "Post Staff Answer"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const statBadgeStyle = (bg, color) => ({
  display: "inline-flex",
  alignItems: "center",
  gap: "4px",
  background: bg,
  color,
  padding: "4px 10px",
  borderRadius: "999px",
  fontSize: "0.78rem",
  fontWeight: 600,
});

const selectStyle = {
  padding: "8px 12px",
  borderRadius: "8px",
  border: "1px solid #cbd5e1",
  background: "#ffffff",
};

const actionBtnStyle = (bg, color) => ({
  display: "inline-flex",
  alignItems: "center",
  gap: "5px",
  background: bg,
  color,
  border: "none",
  padding: "7px 12px",
  borderRadius: "6px",
  fontWeight: 600,
  fontSize: "0.82rem",
  cursor: "pointer",
});

export default ProductQuestions;
