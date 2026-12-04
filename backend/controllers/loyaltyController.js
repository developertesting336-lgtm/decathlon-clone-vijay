import User from "../models/User.js";
import WalletTransaction from "../models/WalletTransaction.js";
import {
  redeemLoyaltyPointsToWallet,
  POINTS_TO_INR_RATE,
  MIN_REDEEM_POINTS,
} from "../services/loyaltyService.js";

/**
 * GET /api/loyalty/summary
 * Returns authenticated user's wallet balance, loyalty points, tier, and transaction ledger.
 */
export const getLoyaltySummary = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const [user, transactions] = await Promise.all([
      User.findById(userId)
        .select("walletBalance loyaltyPoints lifetimeLoyaltyPoints loyaltyTier")
        .lean(),
      WalletTransaction.find({ user: userId })
        .sort({ createdAt: -1 })
        .limit(40)
        .lean(),
    ]);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.status(200).json({
      walletBalance: Number(user.walletBalance || 0),
      loyaltyPoints: Number(user.loyaltyPoints || 0),
      lifetimeLoyaltyPoints: Number(user.lifetimeLoyaltyPoints || 0),
      loyaltyTier: user.loyaltyTier || "Bronze",
      conversionRate: POINTS_TO_INR_RATE,
      minRedeemPoints: MIN_REDEEM_POINTS,
      transactions,
    });
  } catch (error) {
    console.error("Get Loyalty Summary Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * POST /api/loyalty/redeem
 * Convert loyalty points into Decathlon Wallet balance (200 pts = Rs. 100).
 */
export const redeemPoints = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const { points } = req.body;

    const result = await redeemLoyaltyPointsToWallet({ userId, points });
    const transactions = await WalletTransaction.find({ user: userId })
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();

    return res.status(200).json({
      message: `Redeemed ${result.redeemedPoints} points for Rs. ${result.creditedAmount} wallet balance!`,
      ...result,
      transactions,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      message: error.message || "Failed to redeem loyalty points",
    });
  }
};
