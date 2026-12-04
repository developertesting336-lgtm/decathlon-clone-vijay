import crypto from "crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import Stripe from "stripe";
import GiftCard from "../models/GiftCard.js";
import User from "../models/User.js";
import { sendEmail } from "../utils/emailService.js";
import { isRequestAdmin } from "../middleware/authMiddleware.js";
import { validateGiftCardForRedemption } from "../services/giftCardService.js";

const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

const MIN_AMOUNT = 100;
const MAX_AMOUNT = 50000;
const VALID_THEMES = ["classic", "birthday", "sports", "festive"];

const normalizeCode = (raw) =>
  String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

const formatGiftCardCode = (raw16) =>
  raw16.replace(/(.{4})(?=.)/g, "$1-");

const generateUniqueGiftCardCode = async () => {
  for (let i = 0; i < 10; i++) {
    const randomHex = crypto.randomBytes(6).toString("hex").toUpperCase();
    const formatted = formatGiftCardCode(`DCLG${randomHex}`);
    const exists = await GiftCard.exists({ code: formatted });
    if (!exists) return formatted;
  }
  throw new Error("Could not generate unique gift card code");
};

const generateFourDigitPin = () =>
  String(crypto.randomInt(1000, 10000));

const getDefaultExpiryDate = (days = 365) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
};

const sanitizeGiftCard = (card) => {
  if (!card) return null;
  const obj = typeof card.toObject === "function" ? card.toObject() : { ...card };
  delete obj.pinHash;
  return obj;
};

const logDevGiftCard = ({ action, code, pin, recipientEmail }) => {
  if (process.env.NODE_ENV !== "production") {
    console.log(
      `[DEV GIFT CARD] ${action} | Code: ${code} | PIN: ${pin}${
        recipientEmail ? ` | To: ${recipientEmail}` : ""
      }`,
    );
  }
};

const sendGiftCardEmail = async ({ giftCard, pin }) => {
  if (!giftCard?.recipientEmail) {
    return { sent: false, error: "Recipient email is missing" };
  }

  const storeUrl = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/+$/, "");
  const formattedBalance = `Rs. ${Number(giftCard.balance || 0).toLocaleString("en-IN")}`;
  const expiryDate = new Date(giftCard.expiresAt).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const senderLabel = giftCard.senderName || "A friend";
  const recipientLabel = giftCard.recipientName || "Athlete";

  const subject = `You've received a ${formattedBalance} Decathlon Digital Gift Card!`;
  const text = [
    `Hi ${recipientLabel},`,
    ``,
    `${senderLabel} sent you a Decathlon Clone Digital Gift Card worth ${formattedBalance}!`,
    giftCard.personalMessage ? `Message: "${giftCard.personalMessage}"` : "",
    ``,
    `Gift Card Code: ${giftCard.code}`,
    `4-Digit PIN: ${pin}`,
    `Valid Until: ${expiryDate}`,
    ``,
    `Check your balance or shop now at: ${storeUrl}/gift-cards`,
  ]
    .filter(Boolean)
    .join("\n");

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #0082c3; color: #ffffff; padding: 24px;">
        <h2 style="margin: 0;">DECATHLON DIGITAL GIFT CARD</h2>
        <p style="margin: 6px 0 0; opacity: 0.9;">Value: <strong>${formattedBalance}</strong></p>
      </div>
      <div style="padding: 24px;">
        <p>Hi <strong>${recipientLabel}</strong>,</p>
        <p><strong>${senderLabel}</strong> has sent you a Decathlon Digital Gift Card!</p>
        ${
          giftCard.personalMessage
            ? `<blockquote style="background: #f8fafc; border-left: 4px solid #0082c3; padding: 12px 14px; margin: 16px 0; color: #334155;">"${giftCard.personalMessage}"</blockquote>`
            : ""
        }
        <div style="background: #f1f5f9; border-radius: 10px; padding: 16px; margin: 18px 0;">
          <p style="margin: 0 0 8px;"><strong>Card Code:</strong> <span style="font-family: monospace; font-size: 16px; color: #0082c3;">${giftCard.code}</span></p>
          <p style="margin: 0 0 8px;"><strong>4-Digit PIN:</strong> <span style="font-family: monospace; font-size: 16px;">${pin}</span></p>
          <p style="margin: 0;"><strong>Valid Until:</strong> ${expiryDate}</p>
        </div>
        <a href="${storeUrl}/gift-cards" style="display: inline-block; background: #0082c3; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">
          View &amp; Check Balance
        </a>
      </div>
    </div>
  `;

  try {
    await sendEmail({
      to: giftCard.recipientEmail,
      subject,
      text,
      html,
    });
    giftCard.deliveryStatus = "sent";
    giftCard.sentAt = new Date();
    await giftCard.save();
    return { sent: true };
  } catch (err) {
    console.warn("Gift card email send failed:", err.message);
    giftCard.deliveryStatus = "failed";
    await giftCard.save();
    return { sent: false, error: err.message };
  }
};

/**
 * POST /api/gift-cards/purchase
 * Authenticated customer purchases a digital gift card and optionally sends it via email.
 */
export const purchaseGiftCard = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const {
      amount,
      recipientName = "",
      recipientEmail = "",
      senderName = "",
      personalMessage = "",
      theme = "classic",
      paymentMethod = "DEMO",
      useStripe = false,
      sendImmediately = true,
    } = req.body;

    const numericAmount = Number(amount);
    if (
      Number.isNaN(numericAmount) ||
      numericAmount < MIN_AMOUNT ||
      numericAmount > MAX_AMOUNT
    ) {
      return res.status(400).json({
        message: `Gift card amount must be between Rs. ${MIN_AMOUNT} and Rs. ${MAX_AMOUNT}`,
      });
    }

    const cleanEmail = String(recipientEmail || "").trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({
        message: "Valid recipient email is required",
      });
    }

    const safeTheme = VALID_THEMES.includes(theme) ? theme : "classic";
    const buyer = await User.findById(userId).select("name email").lean();
    const resolvedSenderName =
      String(senderName || "").trim() || buyer?.name || "A Decathlon Shopper";

    const code = await generateUniqueGiftCardCode();
    const rawPin = generateFourDigitPin();
    const pinHash = await bcrypt.hash(rawPin, 10);
    logDevGiftCard({
      action: "Purchased",
      code,
      pin: rawPin,
      recipientEmail: cleanEmail,
    });

    let clientSecret = null;
    let stripePaymentIntentId = "";
    const isStripePending = Boolean(useStripe && stripe && paymentMethod === "CARD");

    if (isStripePending) {
      const paymentIntent = await stripe.paymentIntents.create({
        amount: Math.round(numericAmount * 100),
        currency: "inr",
        metadata: {
          type: "gift_card",
          code,
          purchasedBy: String(userId),
        },
      });
      clientSecret = paymentIntent.client_secret;
      stripePaymentIntentId = paymentIntent.id;
    }

    const giftCard = await GiftCard.create({
      code,
      pinHash,
      initialBalance: numericAmount,
      balance: numericAmount,
      theme: safeTheme,
      purchasedBy: userId,
      recipientName: String(recipientName || "").trim(),
      recipientEmail: cleanEmail,
      senderName: resolvedSenderName,
      personalMessage: String(personalMessage || "").trim().slice(0, 300),
      status: isStripePending ? "pending_payment" : "active",
      paymentMethod: ["CARD", "UPI", "DEMO"].includes(paymentMethod)
        ? paymentMethod
        : "DEMO",
      paymentStatus: isStripePending ? "pending" : "paid",
      stripePaymentIntentId,
      expiresAt: getDefaultExpiryDate(365),
      transactions: [
        {
          type: "credit",
          amount: numericAmount,
          note: "Digital gift card purchased",
        },
      ],
    });

    let emailResult = { sent: false };
    if (!isStripePending && sendImmediately) {
      emailResult = await sendGiftCardEmail({ giftCard, pin: rawPin });
    }

    return res.status(201).json({
      message: isStripePending
        ? "Payment intent created. Complete payment to activate gift card."
        : emailResult.sent
        ? "Digital gift card purchased and sent via email!"
        : "Digital gift card created!",
      giftCard: sanitizeGiftCard(giftCard),
      pin: rawPin,
      clientSecret,
      emailSent: emailResult.sent,
      emailWarning: emailResult.sent ? null : emailResult.error || null,
    });
  } catch (error) {
    console.error("Purchase Gift Card Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * POST /api/gift-cards/:id/confirm-payment
 * Confirm Stripe payment, activate gift card, and email recipient.
 */
export const confirmGiftCardPayment = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id || req.user?._id;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ message: "Gift card not found" });
    }

    const giftCard = await GiftCard.findOne({ _id: id, purchasedBy: userId });
    if (!giftCard) {
      return res.status(404).json({ message: "Gift card not found" });
    }

    if (giftCard.stripePaymentIntentId && stripe) {
      const intent = await stripe.paymentIntents.retrieve(
        giftCard.stripePaymentIntentId,
      );
      if (intent.status !== "succeeded") {
        return res.status(400).json({
          message: `Payment not completed (status: ${intent.status})`,
        });
      }
    }

    const freshPin = generateFourDigitPin();
    giftCard.pinHash = await bcrypt.hash(freshPin, 10);
    giftCard.status = "active";
    giftCard.paymentStatus = "paid";
    await giftCard.save();

    logDevGiftCard({
      action: "Confirmed",
      code: giftCard.code,
      pin: freshPin,
      recipientEmail: giftCard.recipientEmail,
    });

    const emailResult = await sendGiftCardEmail({ giftCard, pin: freshPin });

    return res.status(200).json({
      message: emailResult.sent
        ? "Gift card activated and emailed!"
        : "Gift card activated!",
      giftCard: sanitizeGiftCard(giftCard),
      pin: freshPin,
      emailSent: emailResult.sent,
    });
  } catch (error) {
    console.error("Confirm Gift Card Payment Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * POST /api/gift-cards/:id/send
 * Send or resend a digital gift card to recipientEmail (regenerates a fresh PIN).
 */
export const sendOrResendGiftCard = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id || req.user?._id;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ message: "Gift card not found" });
    }

    const giftCard = await GiftCard.findById(id);
    if (!giftCard) {
      return res.status(404).json({ message: "Gift card not found" });
    }

    const isOwner = Boolean(
      userId && giftCard.purchasedBy && String(giftCard.purchasedBy) === String(userId),
    );
    if (!isOwner && !isRequestAdmin(req)) {
      return res.status(403).json({ message: "Not authorized to send this gift card" });
    }

    if (giftCard.status !== "active") {
      return res.status(400).json({
        message: `Cannot send gift card with status '${giftCard.status}'`,
      });
    }

    if (req.body?.recipientEmail) {
      const cleanEmail = String(req.body.recipientEmail).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ message: "Invalid recipient email" });
      }
      giftCard.recipientEmail = cleanEmail;
    }
    if (req.body?.recipientName !== undefined) {
      giftCard.recipientName = String(req.body.recipientName).trim();
    }
    if (req.body?.personalMessage !== undefined) {
      giftCard.personalMessage = String(req.body.personalMessage).trim().slice(0, 300);
    }

    const freshPin = generateFourDigitPin();
    giftCard.pinHash = await bcrypt.hash(freshPin, 10);
    await giftCard.save();

    logDevGiftCard({
      action: "Resent",
      code: giftCard.code,
      pin: freshPin,
      recipientEmail: giftCard.recipientEmail,
    });

    const emailResult = await sendGiftCardEmail({ giftCard, pin: freshPin });

    return res.status(200).json({
      message: emailResult.sent
        ? "Gift card sent via email with a fresh PIN!"
        : "PIN regenerated, but email delivery failed. You can share the code & PIN manually.",
      giftCard: sanitizeGiftCard(giftCard),
      pin: freshPin,
      emailSent: emailResult.sent,
      emailWarning: emailResult.sent ? null : emailResult.error || null,
    });
  } catch (error) {
    console.error("Send Gift Card Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * GET /api/gift-cards/my-cards
 * Returns gift cards purchased by or sent to the logged-in user.
 */
export const getMyGiftCards = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const user = await User.findById(userId).select("email").lean();

    const conditions = [{ purchasedBy: userId }];
    if (user?.email) {
      conditions.push({ recipientEmail: user.email.toLowerCase() });
    }

    const cards = await GiftCard.find({ $or: conditions })
      .select("-pinHash")
      .sort({ createdAt: -1 })
      .lean();

    const now = new Date();
    const expiredIds = cards
      .filter((c) => c.status === "active" && new Date(c.expiresAt) < now)
      .map((c) => c._id);
    if (expiredIds.length > 0) {
      await GiftCard.updateMany(
        { _id: { $in: expiredIds } },
        { $set: { status: "expired" } },
      );
      cards.forEach((c) => {
        if (expiredIds.some((id) => String(id) === String(c._id))) {
          c.status = "expired";
        }
      });
    }

    const purchased = cards.filter(
      (c) => c.purchasedBy && String(c.purchasedBy) === String(userId),
    );
    const received = cards.filter(
      (c) => user?.email && c.recipientEmail === user.email.toLowerCase(),
    );

    return res.status(200).json({
      giftCards: cards,
      purchased,
      received,
    });
  } catch (error) {
    console.error("Get My Gift Cards Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * POST /api/gift-cards/check-balance
 * Public endpoint to verify a gift card code + 4-digit PIN and inspect balance.
 */
export const checkGiftCardBalance = async (req, res) => {
  try {
    const rawCode = normalizeCode(req.body?.code);
    const pin = String(req.body?.pin || "").trim();

    if (!rawCode || rawCode.length < 12 || !pin) {
      return res.status(400).json({
        message: "Gift card code and 4-digit PIN are required",
      });
    }

    const formatted = formatGiftCardCode(rawCode);
    const giftCard = await GiftCard.findOne({
      code: { $in: [formatted, rawCode] },
    });

    if (!giftCard) {
      return res.status(404).json({ message: "Gift card not found" });
    }

    const pinMatch = await bcrypt.compare(pin, giftCard.pinHash);
    if (!pinMatch) {
      return res.status(400).json({ message: "Invalid gift card PIN" });
    }

    const isExpired = new Date(giftCard.expiresAt) < new Date();
    if (isExpired && giftCard.status === "active") {
      giftCard.status = "expired";
      await giftCard.save();
    }

    const sortedTransactions = [...(giftCard.transactions || [])]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 20);

    return res.status(200).json({
      valid: giftCard.status === "active" && giftCard.balance > 0,
      code: giftCard.code,
      balance: giftCard.balance,
      initialBalance: giftCard.initialBalance,
      status: giftCard.status,
      theme: giftCard.theme,
      expiresAt: giftCard.expiresAt,
      recipientName: giftCard.recipientName,
      transactions: sortedTransactions,
    });
  } catch (error) {
    console.error("Check Gift Card Balance Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * GET /api/gift-cards/admin/all
 * Admin endpoint to list all gift cards and summary stats.
 */
export const getAllGiftCardsAdmin = async (req, res) => {
  try {
    const { status = "all", search = "" } = req.query;

    const all = await GiftCard.find({})
      .select("-pinHash")
      .populate("purchasedBy", "name email")
      .sort({ createdAt: -1 })
      .lean();

    const now = new Date();
    const expiredIds = all
      .filter((c) => c.status === "active" && new Date(c.expiresAt) < now)
      .map((c) => c._id);
    if (expiredIds.length > 0) {
      await GiftCard.updateMany(
        { _id: { $in: expiredIds } },
        { $set: { status: "expired" } },
      );
      all.forEach((c) => {
        if (expiredIds.some((id) => String(id) === String(c._id))) {
          c.status = "expired";
        }
      });
    }

    const stats = {
      total: all.length,
      active: all.filter((c) => c.status === "active").length,
      sent: all.filter((c) => c.deliveryStatus === "sent").length,
      totalIssuedValue: all.reduce((sum, c) => sum + Number(c.initialBalance || 0), 0),
      totalRemainingBalance: all
        .filter((c) => c.status === "active")
        .reduce((sum, c) => sum + Number(c.balance || 0), 0),
    };

    let filtered = all;
    if (status !== "all") {
      filtered = filtered.filter((c) => c.status === status);
    }

    const q = String(search || "").trim().toLowerCase();
    if (q) {
      filtered = filtered.filter(
        (c) =>
          String(c.code || "").toLowerCase().includes(q) ||
          String(c.recipientEmail || "").toLowerCase().includes(q) ||
          String(c.recipientName || "").toLowerCase().includes(q) ||
          String(c.senderName || "").toLowerCase().includes(q),
      );
    }

    return res.status(200).json({
      giftCards: filtered,
      stats,
    });
  } catch (error) {
    console.error("Admin Get Gift Cards Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * POST /api/gift-cards/admin/create
 * Admin creates a digital gift card and optionally emails it to a recipient.
 */
export const adminCreateGiftCard = async (req, res) => {
  try {
    const {
      amount,
      recipientName = "",
      recipientEmail = "",
      senderName = "Decathlon Team",
      personalMessage = "",
      theme = "classic",
      expiryDays = 365,
      sendEmailNow = true,
    } = req.body;

    const numericAmount = Number(amount);
    if (
      Number.isNaN(numericAmount) ||
      numericAmount < MIN_AMOUNT ||
      numericAmount > MAX_AMOUNT
    ) {
      return res.status(400).json({
        message: `Gift card amount must be between Rs. ${MIN_AMOUNT} and Rs. ${MAX_AMOUNT}`,
      });
    }

    const cleanEmail = String(recipientEmail || "").trim().toLowerCase();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ message: "Invalid recipient email" });
    }

    const code = await generateUniqueGiftCardCode();
    const rawPin = generateFourDigitPin();
    const pinHash = await bcrypt.hash(rawPin, 10);
    logDevGiftCard({
      action: "Admin Created",
      code,
      pin: rawPin,
      recipientEmail: cleanEmail,
    });

    const giftCard = await GiftCard.create({
      code,
      pinHash,
      initialBalance: numericAmount,
      balance: numericAmount,
      theme: VALID_THEMES.includes(theme) ? theme : "classic",
      purchasedBy: req.user?.id || req.user?._id || null,
      recipientName: String(recipientName || "").trim(),
      recipientEmail: cleanEmail,
      senderName: String(senderName || "Decathlon Team").trim(),
      personalMessage: String(personalMessage || "").trim().slice(0, 300),
      status: "active",
      paymentMethod: "ADMIN",
      paymentStatus: "paid",
      expiresAt: getDefaultExpiryDate(Math.max(1, Number(expiryDays) || 365)),
      transactions: [
        {
          type: "credit",
          amount: numericAmount,
          note: "Issued by admin",
        },
      ],
    });

    let emailResult = { sent: false };
    if (cleanEmail && sendEmailNow) {
      emailResult = await sendGiftCardEmail({ giftCard, pin: rawPin });
    }

    return res.status(201).json({
      message: emailResult.sent
        ? "Gift card created and emailed to recipient!"
        : "Gift card created!",
      giftCard: sanitizeGiftCard(giftCard),
      pin: rawPin,
      emailSent: emailResult.sent,
      emailWarning: emailResult.sent ? null : emailResult.error || null,
    });
  } catch (error) {
    console.error("Admin Create Gift Card Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * PATCH /api/gift-cards/admin/:id/status
 * Admin updates gift card status (active / cancelled).
 */
export const adminUpdateGiftCardStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ message: "Gift card not found" });
    }
    if (!["active", "cancelled"].includes(status)) {
      return res.status(400).json({
        message: "status must be 'active' or 'cancelled'",
      });
    }

    const updated = await GiftCard.findByIdAndUpdate(
      id,
      { status },
      { new: true },
    )
      .select("-pinHash")
      .lean();

    if (!updated) {
      return res.status(404).json({ message: "Gift card not found" });
    }

    return res.status(200).json({
      message: `Gift card marked as ${status}`,
      giftCard: updated,
    });
  } catch (error) {
    console.error("Admin Update Gift Card Status Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * POST /api/gift-cards/validate-redemption
 * Authenticated customer validates gift card code + PIN against current order payable amount.
 */
export const validateGiftCardRedemption = async (req, res) => {
  try {
    const { code, pin, orderAmount = 0 } = req.body;
    const { giftCard, applicableAmount, remainingPayable } =
      await validateGiftCardForRedemption({
        code,
        pin,
        payableBeforeGiftCard: orderAmount,
      });

    return res.status(200).json({
      valid: true,
      code: giftCard.code,
      balance: giftCard.balance,
      applicableAmount,
      remainingPayable,
      expiresAt: giftCard.expiresAt,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      valid: false,
      message: error.message || "Failed to validate gift card",
    });
  }
};

/**
 * GET /api/gift-cards/:id/transactions
 * Returns transaction history for a gift card (purchaser, recipient, or admin).
 */
export const getGiftCardTransactions = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id || req.user?._id;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ message: "Gift card not found" });
    }

    const giftCard = await GiftCard.findById(id).select("-pinHash").lean();
    if (!giftCard) {
      return res.status(404).json({ message: "Gift card not found" });
    }

    const user = userId ? await User.findById(userId).select("email").lean() : null;
    const isOwner = Boolean(
      userId && giftCard.purchasedBy && String(giftCard.purchasedBy) === String(userId),
    );
    const isRecipient = Boolean(
      user?.email && giftCard.recipientEmail === user.email.toLowerCase(),
    );

    if (!isOwner && !isRecipient && !isRequestAdmin(req)) {
      return res.status(403).json({
        message: "Not authorized to view transactions for this gift card",
      });
    }

    const transactions = [...(giftCard.transactions || [])].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
    );

    return res.status(200).json({
      code: giftCard.code,
      balance: giftCard.balance,
      initialBalance: giftCard.initialBalance,
      status: giftCard.status,
      expiresAt: giftCard.expiresAt,
      transactions,
    });
  } catch (error) {
    console.error("Get Gift Card Transactions Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * POST /api/gift-cards/admin/:id/adjust-balance
 * Admin credits or debits a gift card's balance with an audit transaction note.
 */
export const adminAdjustGiftCardBalance = async (req, res) => {
  try {
    const { id } = req.params;
    const { action = "credit", amount, note = "" } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ message: "Gift card not found" });
    }
    if (!["credit", "debit"].includes(action)) {
      return res.status(400).json({ message: "action must be 'credit' or 'debit'" });
    }

    const numericAmount = Math.round(Number(amount || 0) * 100) / 100;
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ message: "Amount must be greater than 0" });
    }

    const giftCard = await GiftCard.findById(id);
    if (!giftCard) {
      return res.status(404).json({ message: "Gift card not found" });
    }

    const currentBal = Number(giftCard.balance || 0);
    if (action === "debit" && numericAmount > currentBal) {
      return res.status(400).json({
        message: `Cannot debit Rs. ${numericAmount}; available balance is Rs. ${currentBal}`,
      });
    }

    const nextBalance =
      action === "credit"
        ? Math.round((currentBal + numericAmount) * 100) / 100
        : Math.round((currentBal - numericAmount) * 100) / 100;

    giftCard.balance = nextBalance;
    if (nextBalance > Number(giftCard.initialBalance || 0)) {
      giftCard.initialBalance = nextBalance;
    }

    if (nextBalance <= 0) {
      giftCard.balance = 0;
      giftCard.status = "redeemed";
    } else if (
      giftCard.status === "redeemed" &&
      new Date(giftCard.expiresAt) >= new Date()
    ) {
      giftCard.status = "active";
    }

    giftCard.transactions.push({
      type: action,
      amount: numericAmount,
      note:
        String(note || "").trim() ||
        (action === "credit" ? "Admin balance top-up" : "Admin balance deduction"),
    });

    await giftCard.save();

    return res.status(200).json({
      message: `Gift card balance ${action === "credit" ? "credited" : "debited"} by Rs. ${numericAmount}`,
      giftCard: sanitizeGiftCard(giftCard),
    });
  } catch (error) {
    console.error("Admin Adjust Gift Card Balance Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * PATCH /api/gift-cards/admin/:id/expiry
 * Admin updates or extends a gift card's expiry date.
 */
export const adminUpdateGiftCardExpiry = async (req, res) => {
  try {
    const { id } = req.params;
    const { expiresAt, extendDays } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ message: "Gift card not found" });
    }

    const giftCard = await GiftCard.findById(id);
    if (!giftCard) {
      return res.status(404).json({ message: "Gift card not found" });
    }

    let nextExpiry = null;
    if (extendDays !== undefined && extendDays !== null) {
      const days = Number(extendDays);
      if (Number.isNaN(days) || days <= 0) {
        return res.status(400).json({ message: "extendDays must be positive" });
      }
      const baseDate =
        new Date(giftCard.expiresAt) > new Date()
          ? new Date(giftCard.expiresAt)
          : new Date();
      baseDate.setDate(baseDate.getDate() + days);
      nextExpiry = baseDate;
    } else if (expiresAt) {
      const parsed = new Date(expiresAt);
      if (Number.isNaN(parsed.getTime())) {
        return res.status(400).json({ message: "Invalid expiresAt date" });
      }
      nextExpiry = parsed;
    } else {
      return res.status(400).json({
        message: "Provide either expiresAt or extendDays",
      });
    }

    giftCard.expiresAt = nextExpiry;
    if (
      giftCard.status === "expired" &&
      nextExpiry >= new Date() &&
      Number(giftCard.balance || 0) > 0
    ) {
      giftCard.status = "active";
    } else if (giftCard.status === "active" && nextExpiry < new Date()) {
      giftCard.status = "expired";
    }

    await giftCard.save();

    return res.status(200).json({
      message: "Gift card expiry updated",
      giftCard: sanitizeGiftCard(giftCard),
    });
  } catch (error) {
    console.error("Admin Update Gift Card Expiry Error:", error);
    return res.status(500).json({ message: error.message });
  }
};
