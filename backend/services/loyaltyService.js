import User, { calculateLoyaltyTier } from "../models/User.js";
import WalletTransaction from "../models/WalletTransaction.js";

export const POINTS_TO_INR_RATE = 0.5; // 200 pts = Rs. 100
export const MIN_REDEEM_POINTS = 100;

/**
 * Award loyalty points (1 point per Rs. 100 spent) when an order is delivered.
 * Idempotent per orderId so repeated status updates never double-award.
 */
export const awardOrderLoyaltyPoints = async (order) => {
  if (!order?._id || !order?.user) return null;
  if (order.orderStatus !== "delivered" || order.paymentStatus === "failed") {
    return null;
  }

  const userId = order.user?._id || order.user;
  const alreadyAwarded = await WalletTransaction.exists({
    user: userId,
    orderId: order._id,
    category: "loyalty",
    type: "credit",
  });
  if (alreadyAwarded) return null;

  const earnedPoints = Math.floor(
    Number(order.subtotal || order.totalAmount || 0) / 100,
  );
  if (earnedPoints <= 0) return null;

  const user = await User.findById(userId);
  if (!user) return null;

  user.loyaltyPoints = Number(user.loyaltyPoints || 0) + earnedPoints;
  user.lifetimeLoyaltyPoints =
    Number(user.lifetimeLoyaltyPoints || 0) + earnedPoints;
  user.loyaltyTier = calculateLoyaltyTier(user.lifetimeLoyaltyPoints);
  await user.save();

  const shortOrderId = String(order._id).slice(-8).toUpperCase();
  await WalletTransaction.create({
    user: user._id,
    category: "loyalty",
    type: "credit",
    amount: earnedPoints,
    balanceAfter: user.loyaltyPoints,
    orderId: order._id,
    description: `Earned from delivered order #${shortOrderId}`,
  });

  return { earnedPoints, loyaltyPoints: user.loyaltyPoints };
};

/**
 * Atomically convert loyalty points into Decathlon Wallet balance (200 pts = Rs. 100).
 */
export const redeemLoyaltyPointsToWallet = async ({ userId, points }) => {
  const pts = Math.floor(Number(points || 0));
  if (!Number.isSafeInteger(pts) || pts < MIN_REDEEM_POINTS || pts % 100 !== 0) {
    const err = new Error(
      `Points to redeem must be a multiple of 100 (minimum ${MIN_REDEEM_POINTS} pts)`,
    );
    err.statusCode = 400;
    throw err;
  }

  const creditInr = Math.round(pts * POINTS_TO_INR_RATE * 100) / 100;

  const updatedUser = await User.findOneAndUpdate(
    { _id: userId, loyaltyPoints: { $gte: pts } },
    {
      $inc: {
        loyaltyPoints: -pts,
        walletBalance: creditInr,
      },
    },
    { new: true },
  );

  if (!updatedUser) {
    const err = new Error("Insufficient loyalty points balance");
    err.statusCode = 400;
    throw err;
  }

  await WalletTransaction.insertMany([
    {
      user: userId,
      category: "loyalty",
      type: "debit",
      amount: pts,
      balanceAfter: updatedUser.loyaltyPoints,
      description: `Redeemed ${pts} pts for Rs. ${creditInr} wallet balance`,
    },
    {
      user: userId,
      category: "wallet",
      type: "credit",
      amount: creditInr,
      balanceAfter: updatedUser.walletBalance,
      description: `Converted from ${pts} loyalty points`,
    },
  ]);

  return {
    redeemedPoints: pts,
    creditedAmount: creditInr,
    walletBalance: updatedUser.walletBalance,
    loyaltyPoints: updatedUser.loyaltyPoints,
    loyaltyTier: updatedUser.loyaltyTier,
  };
};

/**
 * Atomically debit Decathlon Wallet balance during checkout.
 */
export const debitWalletAtomically = async ({ userId, amount, orderId }) => {
  const numericAmount = Math.round(Number(amount || 0) * 100) / 100;
  if (!userId || numericAmount <= 0) return null;

  const updatedUser = await User.findOneAndUpdate(
    { _id: userId, walletBalance: { $gte: numericAmount } },
    { $inc: { walletBalance: -numericAmount } },
    { new: true },
  );

  if (!updatedUser) {
    const err = new Error("Insufficient wallet balance");
    err.statusCode = 409;
    throw err;
  }

  const shortOrderId = String(orderId || "").slice(-8).toUpperCase();
  await WalletTransaction.create({
    user: userId,
    category: "wallet",
    type: "debit",
    amount: numericAmount,
    balanceAfter: updatedUser.walletBalance,
    orderId: orderId || null,
    description: `Paid towards order #${shortOrderId}`,
  });

  return updatedUser;
};

/**
 * Credit wallet balance (e.g., refund on order cancellation).
 */
export const creditWallet = async ({
  userId,
  amount,
  orderId = null,
  description = "",
}) => {
  const numericAmount = Math.round(Number(amount || 0) * 100) / 100;
  if (!userId || numericAmount <= 0) return null;

  const updatedUser = await User.findByIdAndUpdate(
    userId,
    { $inc: { walletBalance: numericAmount } },
    { new: true },
  );

  if (!updatedUser) return null;

  const shortOrderId = orderId ? String(orderId).slice(-8).toUpperCase() : "";
  await WalletTransaction.create({
    user: userId,
    category: "wallet",
    type: "credit",
    amount: numericAmount,
    balanceAfter: updatedUser.walletBalance,
    orderId: orderId || null,
    description:
      description ||
      (shortOrderId
        ? `Refunded from cancelled order #${shortOrderId}`
        : "Wallet credited"),
  });

  return updatedUser;
};
