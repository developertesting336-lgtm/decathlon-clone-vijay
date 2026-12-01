import express from "express";
import jwt from "jsonwebtoken";
import authMiddleware from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/adminMiddleware.js";
import policyUpload from "../middleware/policyUploadMiddleware.js";
import {
  uploadAndIngestPolicy,
  ingestRawPolicy,
  listPolicies,
  deletePolicy,
  reindexPolicies,
  chatWithPolicies,
} from "../controllers/policyController.js";

const router = express.Router();

/**
 * Optional auth middleware for public policy chat.
 */
const optionalAuth = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ") && process.env.JWT_SECRET) {
      const token = authHeader.split(" ")[1];
      if (token) {
        req.user = jwt.verify(token, process.env.JWT_SECRET);
      }
    }
  } catch {
    // Ignore invalid tokens for public chat
  }
  next();
};

/**
 * Simple sliding-window IP rate limiter for /api/policies/chat (25 requests/minute).
 */
const chatRateBuckets = new Map();
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 25;

const policyChatRateLimiter = (req, res, next) => {
  const ip = req.ip || req.headers["x-forwarded-for"] || "unknown";
  const now = Date.now();
  const timestamps = (chatRateBuckets.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);

  if (timestamps.length >= RATE_MAX_REQUESTS) {
    return res.status(429).json({
      success: false,
      message: "Too many policy chat requests. Please wait a moment and try again.",
    });
  }

  timestamps.push(now);
  chatRateBuckets.set(ip, timestamps);
  next();
};

// Public RAG Policy Chat Endpoint
router.post("/chat", policyChatRateLimiter, optionalAuth, chatWithPolicies);

// Admin-Protected Policy Management Endpoints
router.get("/", authMiddleware, requirePermission("aiKnowledge", "view"), listPolicies);
router.post(
  "/upload",
  authMiddleware,
  requirePermission("aiKnowledge", "create"),
  (req, res, next) => {
    policyUpload.single("file")(req, res, (err) => {
      if (err) {
        return res.status(400).json({ success: false, message: err.message });
      }
      next();
    });
  },
  uploadAndIngestPolicy
);
router.post("/ingest", authMiddleware, requirePermission("aiKnowledge", "create"), ingestRawPolicy);
router.post("/reindex", authMiddleware, requirePermission("aiKnowledge", "edit"), reindexPolicies);
router.delete("/:id", authMiddleware, requirePermission("aiKnowledge", "delete"), deletePolicy);

export default router;
