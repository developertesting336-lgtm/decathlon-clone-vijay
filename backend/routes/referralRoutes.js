import express from "express";
import {
  getMyReferrals,
  validateReferralCode,
  getAdminReferrals,
  updateAdminReferralSettings,
} from "../controllers/referralController.js";
import authMiddleware from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/adminMiddleware.js";

const router = express.Router();

router.get("/validate/:code", validateReferralCode);
router.get("/me", authMiddleware, getMyReferrals);

router.get(
  "/admin",
  authMiddleware,
  requirePermission("users", "view"),
  getAdminReferrals,
);

router.put(
  "/admin/settings",
  authMiddleware,
  requirePermission("users", "edit"),
  updateAdminReferralSettings,
);

export default router;
