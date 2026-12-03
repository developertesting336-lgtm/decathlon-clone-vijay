import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  FiMessageCircle,
  FiSearch,
  FiThumbsUp,
  FiCheckCircle,
  FiShield,
  FiSend,
  FiTrash2,
} from "react-icons/fi";
import toast from "react-hot-toast";
import api from "../../api/axios";
import "./ProductQA.css";

const formatDate = (dateString) => {
  if (!dateString) return "";
  try {
    return new Date(dateString).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "";
  }
};

const getCurrentUserId = () => {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?._id || parsed?.id || null;
  } catch {
    return null;
  }
};

const ProductQA = ({ productId }) => {
  const navigate = useNavigate();

  const [questions, setQuestions] = useState([]);
  const [stats, setStats] = useState({
    totalQuestions: 0,
    answeredCount: 0,
    unansweredCount: 0,
    staffAnsweredCount: 0,
  });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("recent");

  // Ask question form
  const [showAskForm, setShowAskForm] = useState(false);
  const [questionText, setQuestionText] = useState("");
  const [submittingQuestion, setSubmittingQuestion] = useState(false);

  // Answer form per question
  const [answeringQuestionId, setAnsweringQuestionId] = useState(null);
  const [answerText, setAnswerText] = useState("");
  const [submittingAnswer, setSubmittingAnswer] = useState(false);

  const currentUserId = getCurrentUserId();
  const isLoggedIn = Boolean(localStorage.getItem("token"));

  const fetchQuestions = useCallback(async () => {
    if (!productId) return;
    try {
      setLoading(true);
      const res = await api.get(`/product-questions/product/${productId}`, {
        params: { search, filter, sort, limit: 20 },
      });
      setQuestions(res.data?.questions || []);
      if (res.data?.stats) {
        setStats(res.data.stats);
      }
    } catch (err) {
      console.error("Failed to fetch product questions:", err);
    } finally {
      setLoading(false);
    }
  }, [productId, search, filter, sort]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchQuestions();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchQuestions]);

  const handleRequireLogin = (actionLabel) => {
    toast.error(`Please login to ${actionLabel}`);
    navigate("/login");
  };

  const handleAskSubmit = async (e) => {
    e.preventDefault();
    if (!isLoggedIn) {
      handleRequireLogin("ask a question");
      return;
    }
    const trimmed = questionText.trim();
    if (trimmed.length < 5) {
      toast.error("Please enter at least 5 characters for your question");
      return;
    }

    try {
      setSubmittingQuestion(true);
      await api.post(`/product-questions/product/${productId}`, {
        question: trimmed,
      });
      toast.success("Question posted!");
      setQuestionText("");
      setShowAskForm(false);
      fetchQuestions();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to post question");
    } finally {
      setSubmittingQuestion(false);
    }
  };

  const handleAnswerSubmit = async (e, questionId) => {
    e.preventDefault();
    if (!isLoggedIn) {
      handleRequireLogin("post an answer");
      return;
    }
    const trimmed = answerText.trim();
    if (trimmed.length < 2) {
      toast.error("Please enter a valid answer");
      return;
    }

    try {
      setSubmittingAnswer(true);
      await api.post(`/product-questions/${questionId}/answer`, {
        answer: trimmed,
      });
      toast.success("Answer posted!");
      setAnswerText("");
      setAnsweringQuestionId(null);
      fetchQuestions();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to post answer");
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const handleToggleQuestionHelpful = async (questionId) => {
    if (!isLoggedIn) {
      handleRequireLogin("vote");
      return;
    }
    try {
      await api.post(`/product-questions/${questionId}/helpful`);
      fetchQuestions();
    } catch (err) {
      toast.error("Failed to update vote");
    }
  };

  const handleToggleAnswerHelpful = async (questionId, answerId) => {
    if (!isLoggedIn) {
      handleRequireLogin("vote");
      return;
    }
    try {
      await api.post(
        `/product-questions/${questionId}/answers/${answerId}/helpful`
      );
      fetchQuestions();
    } catch (err) {
      toast.error("Failed to update vote");
    }
  };

  const handleDeleteQuestion = async (questionId) => {
    try {
      await api.delete(`/product-questions/${questionId}`);
      toast.success("Question deleted");
      fetchQuestions();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete question");
    }
  };

  return (
    <section className="pqa-section" id="product-qa-section">
      <div className="pqa-header">
        <div className="pqa-title-wrap">
          <h2 className="pqa-title">
            <FiMessageCircle className="pqa-title-icon" /> Customer Questions &
            Answers
          </h2>
          <p className="pqa-subtitle">
            {stats.totalQuestions} questions • {stats.staffAnsweredCount}{" "}
            answered by Decathlon Staff
          </p>
        </div>

        <button
          type="button"
          className="pqa-ask-btn"
          onClick={() => {
            if (!isLoggedIn) {
              handleRequireLogin("ask a question");
              return;
            }
            setShowAskForm((prev) => !prev);
          }}
        >
          {showAskForm ? "Close" : "Ask a Question"}
        </button>
      </div>

      {showAskForm && (
        <form className="pqa-ask-form" onSubmit={handleAskSubmit}>
          <label htmlFor="pqa-question-input" className="pqa-form-label">
            Your Question about this product
          </label>
          <textarea
            id="pqa-question-input"
            className="pqa-textarea"
            rows={3}
            maxLength={500}
            placeholder="Ask about sizing, material, durability, waterproofing, or usage..."
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            required
          />
          <div className="pqa-form-footer">
            <span className="pqa-char-count">{questionText.length}/500</span>
            <button
              type="submit"
              className="pqa-submit-btn"
              disabled={submittingQuestion}
            >
              <FiSend />{" "}
              {submittingQuestion ? "Posting..." : "Post Question"}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Controls */}
      <div className="pqa-controls">
        <div className="pqa-search-box">
          <FiSearch className="pqa-search-icon" />
          <input
            type="text"
            className="pqa-search-input"
            placeholder="Search questions or answers..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="pqa-filter-pills">
          {[
            { id: "all", label: `All (${stats.totalQuestions})` },
            { id: "staff", label: `Staff Answered (${stats.staffAnsweredCount})` },
            { id: "answered", label: `Answered (${stats.answeredCount})` },
            { id: "unanswered", label: `Unanswered (${stats.unansweredCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`pqa-pill ${filter === tab.id ? "active" : ""}`}
              onClick={() => setFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          className="pqa-sort-select"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          aria-label="Sort questions"
        >
          <option value="recent">Most Recent</option>
          <option value="helpful">Most Helpful</option>
        </select>
      </div>

      {/* Questions List */}
      {loading ? (
        <div className="pqa-empty">Loading questions...</div>
      ) : questions.length === 0 ? (
        <div className="pqa-empty">
          No questions match your search yet. Be the first to ask about this
          product!
        </div>
      ) : (
        <div className="pqa-list">
          {questions.map((q) => {
            const qHelpfulCount = q.helpfulVotes?.length || 0;
            const qHasVoted = Boolean(
              currentUserId &&
                (q.helpfulVotes || []).some(
                  (id) => String(id) === String(currentUserId)
                )
            );
            const isOwner = Boolean(
              currentUserId &&
                (q.user?._id || q.user) &&
                String(q.user?._id || q.user) === String(currentUserId)
            );

            return (
              <div key={q._id} className="pqa-card">
                <div className="pqa-question-row">
                  <span className="pqa-q-badge">Q</span>
                  <div className="pqa-question-body">
                    <p className="pqa-question-text">{q.question}</p>
                    <div className="pqa-meta">
                      <span className="pqa-author">
                        {q.user?.name || "Customer"}
                      </span>
                      {q.isVerifiedBuyer && (
                        <span className="pqa-badge verified">
                          <FiCheckCircle /> Verified Buyer
                        </span>
                      )}
                      <span className="pqa-dot">•</span>
                      <span>{formatDate(q.createdAt)}</span>
                    </div>
                  </div>

                  <div className="pqa-question-actions">
                    <button
                      type="button"
                      className={`pqa-helpful-btn ${qHasVoted ? "voted" : ""}`}
                      onClick={() => handleToggleQuestionHelpful(q._id)}
                      title="Mark question as helpful"
                    >
                      <FiThumbsUp /> Helpful ({qHelpfulCount})
                    </button>
                    {isOwner && (
                      <button
                        type="button"
                        className="pqa-delete-btn"
                        onClick={() => handleDeleteQuestion(q._id)}
                        title="Delete your question"
                      >
                        <FiTrash2 />
                      </button>
                    )}
                  </div>
                </div>

                {/* Answers */}
                <div className="pqa-answers-wrap">
                  {(q.answers || []).length === 0 ? (
                    <div className="pqa-no-answers">
                      No answers yet. Have you used this product?
                    </div>
                  ) : (
                    (q.answers || []).map((ans) => {
                      const aHelpfulCount = ans.helpfulVotes?.length || 0;
                      const aHasVoted = Boolean(
                        currentUserId &&
                          (ans.helpfulVotes || []).some(
                            (id) => String(id) === String(currentUserId)
                          )
                      );

                      return (
                        <div
                          key={ans._id}
                          className={`pqa-answer-item ${
                            ans.isStaff ? "is-staff" : ""
                          }`}
                        >
                          <span
                            className={`pqa-a-badge ${
                              ans.isStaff ? "staff" : ""
                            }`}
                          >
                            A
                          </span>
                          <div className="pqa-answer-body">
                            <p className="pqa-answer-text">{ans.answer}</p>
                            <div className="pqa-meta">
                              <span className="pqa-author">
                                {ans.user?.name ||
                                  (ans.isStaff ? "Decathlon Team" : "Customer")}
                              </span>
                              {ans.isStaff && (
                                <span className="pqa-badge staff">
                                  <FiShield /> Decathlon{" "}
                                  {ans.staffRole || "Staff"}
                                </span>
                              )}
                              {!ans.isStaff && ans.isVerifiedBuyer && (
                                <span className="pqa-badge verified">
                                  <FiCheckCircle /> Verified Buyer
                                </span>
                              )}
                              <span className="pqa-dot">•</span>
                              <span>{formatDate(ans.createdAt)}</span>
                              <button
                                type="button"
                                className={`pqa-inline-helpful ${
                                  aHasVoted ? "voted" : ""
                                }`}
                                onClick={() =>
                                  handleToggleAnswerHelpful(q._id, ans._id)
                                }
                              >
                                <FiThumbsUp /> {aHelpfulCount}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}

                  {/* Reply toggle */}
                  <div className="pqa-reply-bar">
                    <button
                      type="button"
                      className="pqa-reply-toggle"
                      onClick={() => {
                        if (!isLoggedIn) {
                          handleRequireLogin("answer this question");
                          return;
                        }
                        setAnsweringQuestionId((prev) =>
                          prev === q._id ? null : q._id
                        );
                        setAnswerText("");
                      }}
                    >
                      {answeringQuestionId === q._id
                        ? "Cancel"
                        : "Answer this question"}
                    </button>
                  </div>

                  {answeringQuestionId === q._id && (
                    <form
                      className="pqa-answer-form"
                      onSubmit={(e) => handleAnswerSubmit(e, q._id)}
                    >
                      <textarea
                        className="pqa-textarea"
                        rows={2}
                        maxLength={1000}
                        placeholder="Share your experience or helpful answer..."
                        value={answerText}
                        onChange={(e) => setAnswerText(e.target.value)}
                        required
                      />
                      <div className="pqa-form-footer">
                        <span className="pqa-char-count">
                          {answerText.length}/1000
                        </span>
                        <button
                          type="submit"
                          className="pqa-submit-btn"
                          disabled={submittingAnswer}
                        >
                          <FiSend />{" "}
                          {submittingAnswer ? "Posting..." : "Post Answer"}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default ProductQA;
