import express from "express";
import {
  getChallenges,
  getChallengeById,
  getGlobalLeaderboard,
  getMyChallengeSummary,
  joinChallenge,
  logChallengeActivity,
  getAdminChallenges,
  createChallenge,
  updateChallenge,
  deleteChallenge,
} from "../controllers/challengeController.js";
import authMiddleware from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/adminMiddleware.js";
import upload from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.get("/admin/all", authMiddleware, requirePermission("categories", "view"), getAdminChallenges);
router.get("/leaderboard/global", getGlobalLeaderboard);
router.get("/my/summary", authMiddleware, getMyChallengeSummary);

router.get("/", getChallenges);
router.get("/:id", getChallengeById);

router.post("/:id/join", authMiddleware, joinChallenge);
router.post("/:id/log", authMiddleware, logChallengeActivity);

router.post(
  "/",
  authMiddleware,
  requirePermission("categories", "create"),
  upload.single("bannerImage"),
  createChallenge
);

router.put(
  "/:id",
  authMiddleware,
  requirePermission("categories", "edit"),
  upload.single("bannerImage"),
  updateChallenge
);

router.delete(
  "/:id",
  authMiddleware,
  requirePermission("categories", "delete"),
  deleteChallenge
);

export default router;
