import express from "express";
import {
  getLoyaltySummary,
  redeemPoints,
} from "../controllers/loyaltyController.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/summary", authMiddleware, getLoyaltySummary);
router.post("/redeem", authMiddleware, redeemPoints);

export default router;
