import React, { useState, useEffect, useRef } from "react";
import { FaStar, FaRegStar } from "react-icons/fa";
import { FiX, FiAlertCircle, FiCamera, FiTrash2, FiCheckCircle } from "react-icons/fi";
import toast from "react-hot-toast";
import api from "../../api/axios";
import "./ReviewFormModal.css";

const MAX_REVIEW_PHOTOS = 5;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

const RATING_DESCRIPTIONS = {
  1: "Very Bad",
  2: "Needs Improvement",
  3: "Good",
  4: "Very Good",
  5: "Excellent",
};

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

export const resolveReviewImageUrl = (image) => {
  if (!image || typeof image !== "string") return "";
  const trimmed = image.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("blob:") || trimmed.startsWith("data:")) {
    return trimmed;
  }
  const backendUrl = getBackendBaseUrl();
  if (trimmed.startsWith("/uploads/")) return `${backendUrl}${trimmed}`;
  if (trimmed.startsWith("uploads/")) return `${backendUrl}/${trimmed}`;
  return trimmed;
};

const ReviewFormModal = ({
  isOpen,
  onClose,
  productId,
  productName = "Product",
  existingReview = null,
  isVerifiedPurchase = false,
  onSuccess,
}) => {
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [existingImages, setExistingImages] = useState([]);
  const [newFiles, setNewFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const fileInputRef = useRef(null);
  const newFilesRef = useRef([]);

  useEffect(() => {
    newFilesRef.current = newFiles;
  }, [newFiles]);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      newFilesRef.current.forEach((item) => {
        if (item.preview) URL.revokeObjectURL(item.preview);
      });
    };
  }, []);

  // Initialize form when modal opens or existingReview changes
  useEffect(() => {
    if (!isOpen) return;

    // Revoke any previous previews
    newFilesRef.current.forEach((item) => {
      if (item.preview) URL.revokeObjectURL(item.preview);
    });

    if (existingReview) {
      setRating(Number(existingReview.rating) || 5);
      setTitle(existingReview.title || "");
      setComment(existingReview.comment || "");
      setExistingImages(
        Array.isArray(existingReview.images) ? existingReview.images : []
      );
    } else {
      setRating(5);
      setTitle("");
      setComment("");
      setExistingImages([]);
    }
    setNewFiles([]);
    setHoverRating(0);
    setErrorMsg("");
  }, [isOpen, existingReview]);

  if (!isOpen) return null;

  const totalPhotos = existingImages.length + newFiles.length;
  const remainingSlots = MAX_REVIEW_PHOTOS - totalPhotos;

  const handleFileSelect = (e) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = "";
    if (selected.length === 0) return;

    setErrorMsg("");

    if (remainingSlots <= 0) {
      setErrorMsg(`You can upload up to ${MAX_REVIEW_PHOTOS} photos per review.`);
      return;
    }

    const accepted = [];
    for (const file of selected) {
      if (!file.type.startsWith("image/")) {
        setErrorMsg(`"${file.name}" is not a valid image file.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        setErrorMsg(`"${file.name}" exceeds the 10MB file size limit.`);
        continue;
      }
      if (accepted.length >= remainingSlots) {
        setErrorMsg(`Maximum ${MAX_REVIEW_PHOTOS} photos allowed per review.`);
        break;
      }
      accepted.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        preview: URL.createObjectURL(file),
      });
    }

    if (accepted.length > 0) {
      setNewFiles((prev) => [...prev, ...accepted]);
    }
  };

  const handleRemoveExistingImage = (index) => {
    setExistingImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleRemoveNewFile = (id) => {
    setNewFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.preview) URL.revokeObjectURL(target.preview);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleClose = () => {
    if (submitting) return;
    newFiles.forEach((item) => {
      if (item.preview) URL.revokeObjectURL(item.preview);
    });
    setNewFiles([]);
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!rating || rating < 1 || rating > 5) {
      setErrorMsg("Please select a star rating between 1 and 5.");
      return;
    }
    if (!comment.trim()) {
      setErrorMsg("Please write a few words about your experience.");
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      setErrorMsg("Please login to submit your review.");
      return;
    }

    try {
      setSubmitting(true);
      setErrorMsg("");

      const formData = new FormData();
      formData.append("rating", String(Number(rating)));
      formData.append("title", title.trim());
      formData.append("comment", comment.trim());

      if (existingReview && existingReview._id) {
        formData.append("existingImages", JSON.stringify(existingImages));
      } else {
        formData.append("productId", productId);
      }

      newFiles.forEach((item) => {
        formData.append("images", item.file);
      });

      const config = {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data",
        },
      };

      let res;
      if (existingReview && existingReview._id) {
        res = await api.put(`/reviews/${existingReview._id}`, formData, config);
        toast.success("Review updated successfully!");
      } else {
        res = await api.post("/reviews", formData, config);
        toast.success("Review submitted successfully! Thank you for your feedback.");
      }

      newFiles.forEach((item) => {
        if (item.preview) URL.revokeObjectURL(item.preview);
      });
      setNewFiles([]);

      if (onSuccess) {
        await onSuccess(res.data);
      }
      onClose();
    } catch (err) {
      console.error("Submit Review Error:", err);
      setErrorMsg(
        err.response?.data?.message || "Failed to submit review. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const showVerifiedBadge =
    isVerifiedPurchase || Boolean(existingReview?.isVerifiedPurchase);

  return (
    <div className="order-detail-modal-backdrop" onClick={handleClose}>
      <div
        className="order-detail-review-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="review-modal-header">
          <div className="review-modal-title-group">
            <div className="review-modal-heading-row">
              <h3>{existingReview ? "Edit Your Review" : "Rate & Review Product"}</h3>
              {showVerifiedBadge && (
                <span className="pdp-verified-purchase-badge" title="Verified Purchase">
                  <FiCheckCircle size={12} style={{ marginRight: 4 }} />
                  Verified Purchase
                </span>
              )}
            </div>
            <span className="review-modal-product-name">{productName}</span>
          </div>
          <button
            type="button"
            className="review-modal-close-btn"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Close review modal"
          >
            <FiX />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="review-modal-form">
          <div className="review-modal-body">
            {errorMsg && (
              <div className="review-modal-error-alert">
                <FiAlertCircle />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Star Rating Picker */}
            <div className="review-form-group">
              <label className="review-form-label">
                Overall Rating <span className="req">*</span>
              </label>
              <div className="review-star-picker-row">
                {[1, 2, 3, 4, 5].map((star) => {
                  const isFilled = (hoverRating || rating) >= star;
                  return (
                    <button
                      key={star}
                      type="button"
                      className="review-star-btn"
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      onClick={() => setRating(star)}
                      aria-label={`Rate ${star} star`}
                    >
                      {isFilled ? (
                        <FaStar size={28} color="#ff9800" />
                      ) : (
                        <FaRegStar size={28} color="#d1d5db" />
                      )}
                    </button>
                  );
                })}
                <span className="review-rating-verbal-tag">
                  {RATING_DESCRIPTIONS[hoverRating || rating] || ""}
                </span>
              </div>
            </div>

            {/* Headline */}
            <div className="review-form-group">
              <label className="review-form-label" htmlFor="review-modal-title">
                Review Headline <span className="optional">(optional)</span>
              </label>
              <input
                id="review-modal-title"
                type="text"
                className="review-form-input"
                placeholder="e.g. Excellent fit, perfect for running"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                disabled={submitting}
              />
            </div>

            {/* Comment */}
            <div className="review-form-group">
              <label className="review-form-label" htmlFor="review-modal-comment">
                Detailed Review <span className="req">*</span>
              </label>
              <textarea
                id="review-modal-comment"
                className="review-form-textarea"
                rows={3}
                placeholder="What did you like or dislike? How was the quality, fit, and comfort during exercise?"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={1000}
                required
                disabled={submitting}
              />
              <span className="review-char-count">
                {comment.length} / 1000 characters
              </span>
            </div>

            {/* Multi-photo Upload */}
            <div className="review-form-group">
              <label className="review-form-label">
                Add Product Photos{" "}
                <span className="optional">
                  (optional, up to {MAX_REVIEW_PHOTOS} photos)
                </span>
              </label>

              <div className="review-photos-uploader">
                {existingImages.map((imgUrl, idx) => (
                  <div key={`existing-${idx}`} className="review-photo-thumb-item">
                    <img
                      src={resolveReviewImageUrl(imgUrl)}
                      alt={`Review upload ${idx + 1}`}
                    />
                    <button
                      type="button"
                      className="review-photo-remove-btn"
                      onClick={() => handleRemoveExistingImage(idx)}
                      disabled={submitting}
                      title="Remove photo"
                      aria-label="Remove photo"
                    >
                      <FiTrash2 size={12} />
                    </button>
                  </div>
                ))}

                {newFiles.map((item, idx) => (
                  <div key={item.id} className="review-photo-thumb-item new-photo">
                    <img src={item.preview} alt={`New upload ${idx + 1}`} />
                    <button
                      type="button"
                      className="review-photo-remove-btn"
                      onClick={() => handleRemoveNewFile(item.id)}
                      disabled={submitting}
                      title="Remove photo"
                      aria-label="Remove photo"
                    >
                      <FiTrash2 size={12} />
                    </button>
                  </div>
                ))}

                {remainingSlots > 0 && (
                  <button
                    type="button"
                    className="review-photo-add-tile"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={submitting}
                  >
                    <FiCamera size={20} />
                    <span>Add Photos</span>
                    <small>
                      {totalPhotos}/{MAX_REVIEW_PHOTOS}
                    </small>
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileSelect}
                  style={{ display: "none" }}
                  disabled={submitting}
                />
              </div>
            </div>
          </div>

          <div className="review-modal-actions">
            <button
              type="button"
              className="btn-review-cancel"
              onClick={handleClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-review-submit"
              disabled={submitting}
            >
              {submitting
                ? "Submitting..."
                : existingReview
                ? "Update Review"
                : "Submit Review"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ReviewFormModal;
