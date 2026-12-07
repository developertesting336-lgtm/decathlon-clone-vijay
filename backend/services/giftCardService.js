import bcrypt from "bcryptjs";
import GiftCard from "../models/GiftCard.js";

export const normalizeGiftCardCode = (raw) =>
  String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

export const formatGiftCardCode = (raw16) =>
  raw16.replace(/(.{4})(?=.)/g, "$1-");

/**
 * Validate a gift card code + 4-digit PIN for checkout redemption.
 * Throws an Error with `statusCode` if invalid, expired, or empty.
 */
export const validateGiftCardForRedemption = async ({
  code,
  pin,
  payableBeforeGiftCard = 0,
  skipPinCheck = false,
}) => {
  const rawCode = normalizeGiftCardCode(code);
  const cleanPin = String(pin || "").trim();

  if (!rawCode || rawCode.length < 12 || (!skipPinCheck && !cleanPin)) {
    const err = new Error("Gift card code and 4-digit PIN are required");
    err.statusCode = 400;
    throw err;
  }

  const formatted = formatGiftCardCode(rawCode);
  const giftCard = await GiftCard.findOne({
    code: { $in: [formatted, rawCode] },
  });

  if (!giftCard) {
    const err = new Error("Gift card not found");
    err.statusCode = 404;
    throw err;
  }

  if (!skipPinCheck) {
    const pinMatch = await bcrypt.compare(cleanPin, giftCard.pinHash);
    if (!pinMatch) {
      const err = new Error("Invalid gift card PIN");
      err.statusCode = 400;
      throw err;
    }
  }

  if (new Date(giftCard.expiresAt) < new Date()) {
    if (giftCard.status === "active") {
      giftCard.status = "expired";
      await giftCard.save();
    }
    const err = new Error("This gift card has expired");
    err.statusCode = 400;
    throw err;
  }

  if (giftCard.status !== "active" || Number(giftCard.balance) <= 0) {
    const err = new Error(
      `Gift card is not redeemable (status: ${giftCard.status}, balance: Rs. ${giftCard.balance})`,
    );
    err.statusCode = 400;
    throw err;
  }

  const basePayable = Math.max(0, Number(payableBeforeGiftCard || 0));
  const applicableAmount =
    Math.round(Math.min(Number(giftCard.balance), basePayable) * 100) / 100;

  return {
    giftCard,
    applicableAmount,
    remainingPayable: Math.max(
      0,
      Math.round((basePayable - applicableAmount) * 100) / 100,
    ),
  };
};

/**
 * Atomically deduct redeemed amount from gift card balance so concurrent
 * requests cannot double-spend the same gift card.
 */
export const redeemGiftCardAtomically = async ({
  giftCardId,
  amount,
  orderId,
}) => {
  const numericAmount = Math.round(Number(amount || 0) * 100) / 100;
  if (!giftCardId || numericAmount <= 0) return null;

  const shortOrderId = String(orderId || "").slice(-8).toUpperCase();
  const updated = await GiftCard.findOneAndUpdate(
    {
      _id: giftCardId,
      status: "active",
      balance: { $gte: numericAmount },
    },
    {
      $inc: { balance: -numericAmount },
      $push: {
        transactions: {
          type: "debit",
          amount: numericAmount,
          orderId,
          note: `Redeemed on order #${shortOrderId}`,
        },
      },
    },
    { new: true },
  );

  if (!updated) {
    const err = new Error("Gift card balance changed or is no longer active");
    err.statusCode = 409;
    throw err;
  }

  if (updated.balance <= 0) {
    updated.balance = 0;
    updated.status = "redeemed";
    await updated.save();
  }

  return updated;
};

/**
 * Credit back redeemed gift card balance (e.g., on order cancellation or admin adjustment).
 */
export const refundGiftCardBalance = async ({
  giftCardId,
  amount,
  orderId = null,
  note = "",
}) => {
  const numericAmount = Math.round(Number(amount || 0) * 100) / 100;
  if (!giftCardId || numericAmount <= 0) return null;

  const giftCard = await GiftCard.findById(giftCardId);
  if (!giftCard) return null;

  giftCard.balance = Math.round((Number(giftCard.balance || 0) + numericAmount) * 100) / 100;
  if (
    giftCard.status === "redeemed" &&
    giftCard.balance > 0 &&
    new Date(giftCard.expiresAt) >= new Date()
  ) {
    giftCard.status = "active";
  }

  const shortOrderId = orderId ? String(orderId).slice(-8).toUpperCase() : "";
  giftCard.transactions.push({
    type: "credit",
    amount: numericAmount,
    orderId: orderId || null,
    note:
      note ||
      (shortOrderId
        ? `Refunded from cancelled order #${shortOrderId}`
        : "Balance credited"),
  });

  await giftCard.save();
  return giftCard;
};
