import React, { useCallback, useEffect, useState } from "react";
import {
  MdArrowDownward,
  MdArrowUpward,
  MdCancel,
  MdCheckCircle,
  MdChevronLeft,
  MdChevronRight,
  MdClose,
  MdDelete,
  MdRefresh,
  MdReply,
  MdSearch,
  MdStar,
  MdUnfoldMore,
  MdVisibilityOff,
} from "react-icons/md";
import toast from "react-hot-toast";
import api from "../api/axios";
import { getCurrentAdminUser, hasPermission } from "../utils/rbac";
import "../styles/AdminExtras.css";

const PAGE_LIMIT = 20;
const COMMENT_TRUNCATE_LIMIT = 110;

const getBackendBaseUrl = () => {
  if (
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.hostname.startsWith("192.168."))
  ) {
    return `http://${window.location.hostname}:5000`;
  }
  return (
    process.env.REACT_APP_API_URL?.replace(/\/api$/, "") ||
    "https://decathlon-backend-3x2b.onrender.com"
  );
};

const resolveImageUrl = (image) => {
  if (!image || typeof image !== "string") return "";
  const trimmed = image.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  const base = getBackendBaseUrl();
  if (trimmed.startsWith("/uploads/")) return `${base}${trimmed}`;
  if (trimmed.startsWith("uploads/")) return `${base}/${trimmed}`;
  return trimmed;
};

const Reviews = () => {
  const currentUser = getCurrentAdminUser();
  const canModerate = hasPermission(currentUser, "reviews", "moderate");
  const canReply = hasPermission(currentUser, "reviews", "reply");
  const canDelete = hasPermission(currentUser, "reviews", "delete");
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [ratingFilter, setRatingFilter] = useState("");
  const [verifiedFilter, setVerifiedFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [withPhotosOnly, setWithPhotosOnly] = useState(false);
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("desc");
  const [statusCounts, setStatusCounts] = useState({
    all: 0,
    approved: 0,
    pending: 0,
    rejected: 0,
  });

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkAction, setBulkAction] = useState("");
  const [actingId, setActingId] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

  // Modals
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'single', review } | { type: 'bulk', count }
  const [replyTarget, setReplyTarget] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [savingReply, setSavingReply] = useState(false);
  const [detailReview, setDetailReview] = useState(null);
  const [gallery, setGallery] = useState({ images: [], index: 0 });

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchReviews = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_LIMIT),
        sortBy,
        sortOrder,
      });
      if (searchQuery) params.set("search", searchQuery);
      if (ratingFilter) params.set("rating", ratingFilter);
      if (verifiedFilter) params.set("verified", verifiedFilter);
      if (statusFilter) params.set("status", statusFilter);
      if (withPhotosOnly) params.set("withPhotos", "true");

      const res = await api.get(`/reviews?${params.toString()}`);
      const fetched = res.data?.reviews || [];
      setReviews(fetched);
      setTotal(res.data?.total || 0);
      setTotalPages(res.data?.pages || 1);
      if (res.data?.statusCounts) {
        setStatusCounts(res.data.statusCounts);
      }
      setSelectedIds([]);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load reviews");
    } finally {
      setLoading(false);
    }
  }, [
    page,
    searchQuery,
    ratingFilter,
    verifiedFilter,
    statusFilter,
    withPhotosOnly,
    sortBy,
    sortOrder,
  ]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  const handleSort = (column) => {
    if (sortBy === column) {
      setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(column);
      setSortOrder("desc");
    }
    setPage(1);
  };

  const renderSortIcon = (column) => {
    if (sortBy !== column) return <MdUnfoldMore size={15} />;
    return sortOrder === "asc" ? (
      <MdArrowUpward size={14} />
    ) : (
      <MdArrowDownward size={14} />
    );
  };

  const allSelected =
    reviews.length > 0 && reviews.every((r) => selectedIds.includes(r._id));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(reviews.map((r) => r._id));
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleModerate = async (reviewId, status) => {
    try {
      setActingId(reviewId);
      await api.patch(`/reviews/${reviewId}/moderate`, { status });
      const label = status === "rejected" ? "hidden" : status;
      toast.success(`Review ${label}`);
      await fetchReviews();
      if (detailReview?._id === reviewId) {
        setDetailReview((prev) => (prev ? { ...prev, moderationStatus: status } : null));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to update review`);
    } finally {
      setActingId("");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setBulkBusy(true);
      if (deleteTarget.type === "single" && deleteTarget.review) {
        await api.delete(`/reviews/${deleteTarget.review._id}`);
        toast.success("Review permanently deleted");
        if (detailReview?._id === deleteTarget.review._id) {
          setDetailReview(null);
        }
      } else if (deleteTarget.type === "bulk") {
        const res = await api.post("/reviews/bulk-moderate", {
          reviewIds: selectedIds,
          action: "delete",
        });
        toast.success(res.data?.message || "Selected reviews deleted");
      }
      setDeleteTarget(null);
      await fetchReviews();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete review(s)");
    } finally {
      setBulkBusy(false);
    }
  };

  const handleApplyBulkAction = async (actionOverride) => {
    const chosen = actionOverride || bulkAction;
    if (!chosen || selectedIds.length === 0) return;

    if (chosen === "delete") {
      setDeleteTarget({ type: "bulk", count: selectedIds.length });
      return;
    }

    try {
      setBulkBusy(true);
      const res = await api.post("/reviews/bulk-moderate", {
        reviewIds: selectedIds,
        action: chosen,
      });
      toast.success(res.data?.message || "Bulk action completed");
      setBulkAction("");
      await fetchReviews();
    } catch (err) {
      toast.error(err.response?.data?.message || "Bulk action failed");
    } finally {
      setBulkBusy(false);
    }
  };

  const openReplyModal = (rev) => {
    setReplyTarget(rev);
    setReplyText(rev.adminReply?.message || "");
  };

  const handleSaveReply = async (e) => {
    e.preventDefault();
    if (!replyTarget) return;
    try {
      setSavingReply(true);
      const res = await api.patch(`/reviews/${replyTarget._id}/reply`, {
        message: replyText,
      });
      toast.success(res.data?.message || "Reply saved");
      setReplyTarget(null);
      await fetchReviews();
      if (detailReview?._id === replyTarget._id && res.data?.review) {
        setDetailReview(res.data.review);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save reply");
    } finally {
      setSavingReply(false);
    }
  };

  const startIndex = total === 0 ? 0 : (page - 1) * PAGE_LIMIT + 1;
  const endIndex = Math.min(page * PAGE_LIMIT, total);

  return (
    <div className="admin-extras-page">
      <div className="extras-header">
        <div>
          <h1>Product Reviews</h1>
          <p>{total} matching customer reviews across the catalog</p>
        </div>
        <button type="button" className="extras-btn-secondary" onClick={fetchReviews}>
          <MdRefresh /> Refresh
        </button>
      </div>

      {/* SEARCH & FILTERS TOOLBAR */}
      <div className="extras-toolbar">
        <div className="extras-search-wrap">
          <MdSearch className="extras-search-icon" size={18} />
          <input
            type="text"
            className="extras-search-input"
            placeholder="Search product, customer, email, or comment..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          {searchInput && (
            <button
              type="button"
              className="extras-search-clear"
              onClick={() => setSearchInput("")}
              aria-label="Clear search"
            >
              <MdClose size={16} />
            </button>
          )}
        </div>

        <select
          className="extras-select"
          value={ratingFilter}
          onChange={(e) => {
            setRatingFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Ratings</option>
          <option value="5">5 Stars</option>
          <option value="4">4 Stars</option>
          <option value="3">3 Stars</option>
          <option value="2">2 Stars</option>
          <option value="1">1 Star</option>
        </select>

        <select
          className="extras-select"
          value={verifiedFilter}
          onChange={(e) => {
            setVerifiedFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Purchases</option>
          <option value="true">Verified Purchase Only</option>
          <option value="false">Unverified Only</option>
        </select>

        <select
          className="extras-select"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Statuses ({statusCounts.all})</option>
          <option value="approved">Approved ({statusCounts.approved})</option>
          <option value="pending">Pending ({statusCounts.pending})</option>
          <option value="rejected">Hidden / Rejected ({statusCounts.rejected})</option>
        </select>

        <label
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: 13,
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            checked={withPhotosOnly}
            onChange={(e) => {
              setWithPhotosOnly(e.target.checked);
              setPage(1);
            }}
          />
          With Photos Only
        </label>
      </div>

      {/* BULK ACTIONS BAR */}
      {(canModerate || canDelete) && selectedIds.length > 0 && (
        <div className="extras-bulk-bar">
          <span style={{ fontWeight: 600, fontSize: 13.5, color: "#1e3a8a" }}>
            {selectedIds.length} review(s) selected
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <select
              className="extras-select"
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value)}
              disabled={bulkBusy}
            >
              <option value="">Bulk Actions...</option>
              {canModerate && <option value="approve">Bulk Approve</option>}
              {canModerate && <option value="reject">Bulk Hide / Reject</option>}
              {canDelete && <option value="delete">Bulk Delete</option>}
            </select>
            <button
              type="button"
              className="extras-btn-primary"
              disabled={!bulkAction || bulkBusy}
              onClick={() => handleApplyBulkAction()}
            >
              Apply
            </button>
            <button
              type="button"
              className="extras-btn-secondary"
              disabled={bulkBusy}
              onClick={() => setSelectedIds([])}
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* REVIEWS TABLE */}
      <div className="extras-card">
        <div className="extras-table-wrap">
          {loading ? (
            <div className="extras-empty">Loading reviews...</div>
          ) : reviews.length === 0 ? (
            <div className="extras-empty">No reviews found.</div>
          ) : (
            <table className="extras-table">
              <thead>
                <tr>
                  <th style={{ width: 36 }}>
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all reviews on page"
                    />
                  </th>
                  <th>Product</th>
                  <th>Customer</th>
                  <th>
                    <button
                      type="button"
                      className="extras-sort-btn"
                      onClick={() => handleSort("rating")}
                    >
                      Rating {renderSortIcon("rating")}
                    </button>
                  </th>
                  <th>Comment</th>
                  <th>Photos</th>
                  <th>Verified</th>
                  <th>Status</th>
                  <th>
                    <button
                      type="button"
                      className="extras-sort-btn"
                      onClick={() => handleSort("createdAt")}
                    >
                      Date {renderSortIcon("createdAt")}
                    </button>
                  </th>
                  <th>Moderation</th>
                </tr>
              </thead>
              <tbody>
                {reviews.map((rev) => {
                  const modStatus = rev.moderationStatus || "approved";
                  const isActing = actingId === rev._id;
                  const commentStr = rev.comment || "";
                  const isLong = commentStr.length > COMMENT_TRUNCATE_LIMIT;
                  const displayComment = isLong
                    ? `${commentStr.slice(0, COMMENT_TRUNCATE_LIMIT)}...`
                    : commentStr;

                  return (
                    <tr key={rev._id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(rev._id)}
                          onChange={() => toggleSelectOne(rev._id)}
                          aria-label={`Select review by ${rev.user?.name || "customer"}`}
                        />
                      </td>
                      <td>{rev.product?.name || "Unknown Product"}</td>
                      <td>
                        <div>{rev.user?.name || "Customer"}</div>
                        <small style={{ color: "#64748b" }}>{rev.user?.email || ""}</small>
                      </td>
                      <td>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            fontWeight: 600,
                          }}
                        >
                          <MdStar style={{ color: "#f59e0b" }} /> {rev.rating}
                        </span>
                      </td>
                      <td style={{ maxWidth: 320 }}>
                        {rev.title && (
                          <div style={{ fontWeight: 600, marginBottom: 2 }}>
                            {rev.title}
                          </div>
                        )}
                        <div>
                          {displayComment}
                          {isLong && (
                            <button
                              type="button"
                              className="extras-read-more-btn"
                              onClick={() => setDetailReview(rev)}
                            >
                              Read more
                            </button>
                          )}
                        </div>
                        {rev.adminReply?.message && (
                          <div
                            style={{
                              marginTop: 6,
                              padding: "6px 8px",
                              background: "#f0f9ff",
                              borderLeft: "3px solid #0284c7",
                              borderRadius: 4,
                              fontSize: 12,
                              color: "#0c4a6e",
                            }}
                          >
                            <strong>Reply:</strong> {rev.adminReply.message}
                          </div>
                        )}
                      </td>
                      <td>
                        {Array.isArray(rev.images) && rev.images.length > 0 ? (
                          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                            {rev.images.map((img, idx) => (
                              <img
                                key={idx}
                                src={resolveImageUrl(img)}
                                alt={`Review upload ${idx + 1}`}
                                onClick={() =>
                                  setGallery({ images: rev.images, index: idx })
                                }
                                style={{
                                  width: 38,
                                  height: 38,
                                  objectFit: "cover",
                                  borderRadius: 4,
                                  border: "1px solid #cbd5e1",
                                  cursor: "pointer",
                                }}
                              />
                            ))}
                          </div>
                        ) : (
                          <span style={{ color: "#94a3b8", fontSize: 12 }}>—</span>
                        )}
                      </td>
                      <td>
                        <span
                          className={`extras-badge ${
                            rev.isVerifiedPurchase ? "green" : "gray"
                          }`}
                        >
                          {rev.isVerifiedPurchase ? "✓ Verified Purchase" : "Unverified"}
                        </span>
                      </td>
                      <td>
                        <select
                          className={`extras-status-select ${modStatus}`}
                          value={modStatus}
                          disabled={isActing || !canModerate}
                          onChange={(e) => handleModerate(rev._id, e.target.value)}
                          aria-label="Change review status"
                        >
                          <option value="approved">Approved</option>
                          <option value="pending">Pending</option>
                          <option value="rejected">Hidden</option>
                        </select>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        {new Date(rev.createdAt).toLocaleDateString("en-IN")}
                      </td>
                      <td>
                        <div className="extras-action-group">
                          {canModerate && (modStatus === "approved" ? (
                            <button
                              type="button"
                              className="extras-btn-hide"
                              disabled={isActing}
                              onClick={() => handleModerate(rev._id, "rejected")}
                              title="Hide review from storefront"
                            >
                              <MdVisibilityOff /> Hide
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="extras-btn-approve"
                                disabled={isActing}
                                onClick={() => handleModerate(rev._id, "approved")}
                              >
                                <MdCheckCircle /> Approve
                              </button>
                              {modStatus === "pending" && (
                                <button
                                  type="button"
                                  className="extras-btn-reject"
                                  disabled={isActing}
                                  onClick={() => handleModerate(rev._id, "rejected")}
                                >
                                  <MdCancel /> Reject
                                </button>
                              )}
                            </>
                          ))}
                          {canReply && (
                            <button
                              type="button"
                              className="extras-btn-reply"
                              disabled={isActing}
                              onClick={() => openReplyModal(rev)}
                            >
                              <MdReply /> {rev.adminReply?.message ? "Edit Reply" : "Reply"}
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              className="extras-btn-danger"
                              disabled={isActing}
                              onClick={() => setDeleteTarget({ type: "single", review: rev })}
                            >
                              <MdDelete /> Remove
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* PAGINATION BAR */}
      {total > 0 && (
        <div className="extras-pagination-bar">
          <span>
            Showing <strong>{startIndex}</strong>–<strong>{endIndex}</strong> of{" "}
            <strong>{total}</strong> reviews
          </span>
          <div className="extras-pagination-controls">
            <button
              type="button"
              className="extras-btn-secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="extras-btn-secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div
          className="extras-modal-backdrop"
          onClick={() => !bulkBusy && setDeleteTarget(null)}
        >
          <div
            className="extras-modal"
            style={{ maxWidth: 440 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ marginTop: 0, color: "#991b1b" }}>
              Permanently Delete{" "}
              {deleteTarget.type === "bulk"
                ? `${deleteTarget.count} Review(s)`
                : "Review"}
              ?
            </h3>
            <p style={{ color: "#475569", fontSize: 14 }}>
              Are you sure you want to permanently delete{" "}
              {deleteTarget.type === "bulk"
                ? "the selected reviews"
                : `this review by ${deleteTarget.review?.user?.name || "Customer"}`}
              ? This action cannot be undone.
            </p>
            <div className="extras-modal-actions">
              <button
                type="button"
                className="extras-btn-secondary"
                disabled={bulkBusy}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="extras-btn-danger"
                style={{ padding: "8px 16px" }}
                disabled={bulkBusy}
                onClick={handleConfirmDelete}
              >
                {bulkBusy ? "Deleting..." : "Yes, Delete Permanently"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REPLY MODAL */}
      {replyTarget && (
        <div
          className="extras-modal-backdrop"
          onClick={() => !savingReply && setReplyTarget(null)}
        >
          <div
            className="extras-modal"
            style={{ maxWidth: 520 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ marginTop: 0 }}>
              Reply to {replyTarget.user?.name || "Customer"}
            </h3>
            <p style={{ color: "#64748b", fontSize: 13, marginBottom: 12 }}>
              Product: <strong>{replyTarget.product?.name || "Product"}</strong>
            </p>
            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: 8,
                padding: 12,
                fontSize: 13.5,
                marginBottom: 14,
              }}
            >
              {replyTarget.title && (
                <div style={{ fontWeight: 600, marginBottom: 4 }}>
                  {replyTarget.title}
                </div>
              )}
              <div>{replyTarget.comment}</div>
            </div>

            <form onSubmit={handleSaveReply}>
              <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600 }}>
                Official Storefront Response
                <textarea
                  rows={4}
                  maxLength={1000}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a helpful response visible to customers on the product page (leave empty to clear reply)..."
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    border: "1px solid #cbd5e1",
                    fontFamily: "inherit",
                    fontSize: 13.5,
                  }}
                  disabled={savingReply}
                />
              </label>
              <div className="extras-modal-actions">
                <button
                  type="button"
                  className="extras-btn-secondary"
                  disabled={savingReply}
                  onClick={() => setReplyTarget(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="extras-btn-primary"
                  disabled={savingReply}
                >
                  {savingReply ? "Saving..." : "Save Reply"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FULL REVIEW DETAIL MODAL */}
      {detailReview && (
        <div
          className="extras-modal-backdrop"
          onClick={() => setDetailReview(null)}
        >
          <div className="extras-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <h3 style={{ margin: 0 }}>{detailReview.product?.name || "Product Review"}</h3>
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "#64748b" }}>
                  By {detailReview.user?.name || "Customer"} ({detailReview.user?.email || ""}) •{" "}
                  {new Date(detailReview.createdAt).toLocaleDateString("en-IN")}
                </p>
              </div>
              <button
                type="button"
                className="extras-btn-secondary"
                onClick={() => setDetailReview(null)}
              >
                <MdClose />
              </button>
            </div>

            <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 700 }}>
                <MdStar style={{ color: "#f59e0b" }} /> {detailReview.rating} / 5
              </span>
              <span
                className={`extras-badge ${
                  detailReview.isVerifiedPurchase ? "green" : "gray"
                }`}
              >
                {detailReview.isVerifiedPurchase ? "✓ Verified Purchase" : "Unverified"}
              </span>
            </div>

            {detailReview.title && (
              <h4 style={{ margin: "14px 0 6px" }}>{detailReview.title}</h4>
            )}
            <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.6, color: "#1e293b" }}>
              {detailReview.comment}
            </p>

            {Array.isArray(detailReview.images) && detailReview.images.length > 0 && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                {detailReview.images.map((img, idx) => (
                  <img
                    key={idx}
                    src={resolveImageUrl(img)}
                    alt={`Review attachment ${idx + 1}`}
                    onClick={() =>
                      setGallery({ images: detailReview.images, index: idx })
                    }
                    style={{
                      width: 72,
                      height: 72,
                      objectFit: "cover",
                      borderRadius: 8,
                      border: "1px solid #cbd5e1",
                      cursor: "pointer",
                    }}
                  />
                ))}
              </div>
            )}

            {detailReview.adminReply?.message && (
              <div
                style={{
                  marginTop: 14,
                  padding: 12,
                  background: "#f0f9ff",
                  borderLeft: "3px solid #0284c7",
                  borderRadius: 6,
                  fontSize: 13.5,
                }}
              >
                <strong>Official Response:</strong>
                <div style={{ marginTop: 4 }}>{detailReview.adminReply.message}</div>
              </div>
            )}

            <div className="extras-modal-actions">
              {canReply && (
                <button
                  type="button"
                  className="extras-btn-reply"
                  onClick={() => openReplyModal(detailReview)}
                >
                  <MdReply /> {detailReview.adminReply?.message ? "Edit Reply" : "Reply"}
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  className="extras-btn-danger"
                  onClick={() =>
                    setDeleteTarget({ type: "single", review: detailReview })
                  }
                >
                  <MdDelete /> Remove
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* IMAGE GALLERY LIGHTBOX MODAL */}
      {gallery.images.length > 0 && (
        <div
          className="extras-modal-backdrop"
          style={{ zIndex: 10050, background: "rgba(15, 23, 42, 0.86)" }}
          onClick={() => setGallery({ images: [], index: 0 })}
        >
          <div
            style={{
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              maxWidth: "90vw",
              maxHeight: "88vh",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {gallery.images.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setGallery((prev) => ({
                    ...prev,
                    index:
                      (prev.index - 1 + prev.images.length) % prev.images.length,
                  }))
                }
                style={{
                  marginRight: 12,
                  width: 38,
                  height: 38,
                  borderRadius: "50%",
                  border: "none",
                  background: "#ffffff",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
                aria-label="Previous attachment"
              >
                <MdChevronLeft size={24} />
              </button>
            )}
            <img
              src={resolveImageUrl(gallery.images[gallery.index])}
              alt={`Review gallery ${gallery.index + 1}`}
              style={{
                maxWidth: "80vw",
                maxHeight: "82vh",
                borderRadius: 8,
                objectFit: "contain",
              }}
            />
            {gallery.images.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setGallery((prev) => ({
                    ...prev,
                    index: (prev.index + 1) % prev.images.length,
                  }))
                }
                style={{
                  marginLeft: 12,
                  width: 38,
                  height: 38,
                  borderRadius: "50%",
                  border: "none",
                  background: "#ffffff",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
                aria-label="Next attachment"
              >
                <MdChevronRight size={24} />
              </button>
            )}
            <div
              style={{
                position: "absolute",
                bottom: -28,
                color: "#e2e8f0",
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {gallery.index + 1} / {gallery.images.length}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Reviews;
