import express from "express";
import {
  getAdminOffers,
  getOfferById,
  createOffer,
  updateOffer,
  deleteOffer,
  toggleOfferStatus,
  getActivePublicOffers,
} from "../controllers/offerController.js";
import authMiddleware from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/adminMiddleware.js";
import {
  cacheResponse,
  invalidateCacheOnSuccess,
} from "../middleware/cacheMiddleware.js";

const router = express.Router();

/* =====================================================
   PUBLIC ROUTES
===================================================== */
router.get("/active", cacheResponse("offers", 300), getActivePublicOffers);

/* =====================================================
   ADMIN ROUTES (Protected by authMiddleware & RBAC)
===================================================== */
router.get("/admin", authMiddleware, requirePermission("offers", "view"), getAdminOffers);
router.post(
  "/admin",
  authMiddleware,
  requirePermission("offers", "create"),
  invalidateCacheOnSuccess("offers", "products"),
  createOffer
);
router.get("/admin/:id", authMiddleware, requirePermission("offers", "view"), getOfferById);
router.put(
  "/admin/:id",
  authMiddleware,
  requirePermission("offers", "edit"),
  invalidateCacheOnSuccess("offers", "products"),
  updateOffer
);
router.patch(
  "/admin/:id/toggle",
  authMiddleware,
  requirePermission("offers", "edit"),
  invalidateCacheOnSuccess("offers", "products"),
  toggleOfferStatus
);
router.delete(
  "/admin/:id",
  authMiddleware,
  requirePermission("offers", "delete"),
  invalidateCacheOnSuccess("offers", "products"),
  deleteOffer
);

export default router;
