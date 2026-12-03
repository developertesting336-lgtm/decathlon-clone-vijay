import express from "express";
import {
  createReview,
  getReviewsByProduct,
  getReviewById,
  getMyReviews,
  getReviewEligibility,
  updateReview,
  moderateReview,
  bulkModerateReviews,
  replyToReview,
  deleteReview,
  getAllReviews,
  getProductReviewSummary,
} from "../controllers/reviewController.js";
import authMiddleware from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/adminMiddleware.js";
import upload from "../middleware/uploadMiddleware.js";

const router = express.Router();

const uploadReviewImages = (req, res, next) => {
  upload.array("images", 5)(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message:
          err.code === "LIMIT_UNEXPECTED_FILE"
            ? "You can upload up to 5 photos per review"
            : err.message || "Invalid image upload",
      });
    }
    next();
  });
};

// Admin: view all reviews
router.get("/", authMiddleware, requirePermission("reviews", "view"), getAllReviews);

// Admin: bulk moderate or delete reviews
router.post("/bulk-moderate", authMiddleware, requirePermission("reviews", "moderate"), bulkModerateReviews);

// Logged in user: get all my reviews
router.get("/my-reviews", authMiddleware, getMyReviews);

// Logged in user: check verified purchase & review eligibility for a product
router.get("/eligibility/:productId", authMiddleware, getReviewEligibility);

// Create review (requires logged in user, supports up to 5 photos)
router.post("/", authMiddleware, uploadReviewImages, createReview);

// Get AI review summary (Pros & Cons) for a product
router.get("/product/:productId/summary", getProductReviewSummary);

// Get reviews for a product
router.get("/product/:productId", getReviewsByProduct);

// Get single review
router.get("/:reviewId", getReviewById);

// Update review (owner or admin, supports up to 5 photos)
router.put("/:reviewId", authMiddleware, uploadReviewImages, updateReview);

// Admin: moderate review (approve / reject / pending)
router.patch("/:reviewId/moderate", authMiddleware, requirePermission("reviews", "moderate"), moderateReview);

// Admin: reply to a review
router.patch("/:reviewId/reply", authMiddleware, requirePermission("reviews", "reply"), replyToReview);

// Delete review (owner or admin)
router.delete("/:reviewId", authMiddleware, deleteReview);

export default router;
