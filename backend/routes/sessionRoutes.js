import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware, { requirePermission } from "../middleware/adminMiddleware.js";
import {
  getAllActiveSessions,
  getMySessions,
  logoutCurrentSession,
  revokeAllUserSessions,
  revokeSession,
} from "../controllers/sessionController.js";

const router = express.Router();

router.get("/me", authMiddleware, adminMiddleware, getMySessions);
router.post("/logout-current", authMiddleware, adminMiddleware, logoutCurrentSession);
router.get("/", authMiddleware, requirePermission("sessions", "view"), getAllActiveSessions);
router.post("/:sessionId/revoke", authMiddleware, adminMiddleware, revokeSession);
router.post(
  "/user/:userId/revoke-all",
  authMiddleware,
  requirePermission("sessions", "revoke"),
  revokeAllUserSessions
);

export default router;
