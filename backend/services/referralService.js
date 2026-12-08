import crypto from "crypto";
import User from "../models/User.js";
import Referral from "../models/Referral.js";
import ReferralSettings from "../models/ReferralSettings.js";
import { creditWallet } from "./loyaltyService.js";

export const generateReferralCodeCandidate = (name = "") => {
  const cleanPrefix = String(name || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 5);
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `DCL-${cleanPrefix || "FIT"}${suffix}`;
};

export const ensureUserReferralCode = async (userId) => {
  if (!userId) return null;
  const user = await User.findById(userId).select("name referralCode");
  if (!user) return null;
  if (user.referralCode) return user.referralCode;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generateReferralCodeCandidate(user.name);
    const exists = await User.exists({ referralCode: candidate });
    if (!exists) {
      user.referralCode = candidate;
      await user.save();
      return candidate;
    }
  }

  const fallback = `DCL-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  user.referralCode = fallback;
  await user.save();
  return fallback;
};

export const validateReferralSignupEligibility = ({
  referrer,
  referee,
  settings,
}) => {
  if (!settings || settings.isEnabled === false) {
    return { ok: false, reason: "Referral program is currently disabled" };
  }
  if (!referrer || !referee) {
    return { ok: false, reason: "Invalid referral code" };
  }
  if (String(referrer._id) === String(referee._id)) {
    return { ok: false, reason: "Self-referral is not allowed" };
  }
  if (
    referrer.email &&
    referee.email &&
    String(referrer.email).toLowerCase() === String(referee.email).toLowerCase()
  ) {
    return { ok: false, reason: "Self-referral is not allowed" };
  }
  if (
    referrer.phone &&
    referee.phone &&
    String(referrer.phone).trim() === String(referee.phone).trim()
  ) {
    return { ok: false, reason: "Self-referral is not allowed" };
  }
  return { ok: true };
};

export const applyReferralOnSignup = async ({ newUser, referralCode }) => {
  const cleanCode = String(referralCode || "").trim().toUpperCase();
  if (!cleanCode || !newUser?._id) return null;

  const settings = await ReferralSettings.getSettings();
  if (!settings.isEnabled) return null;

  const referrer = await User.findOne({ referralCode: cleanCode }).select(
    "_id name email phone",
  );
  const eligibility = validateReferralSignupEligibility({
    referrer,
    referee: newUser,
    settings,
  });
  if (!eligibility.ok) return null;

  const existing = await Referral.findOne({ referee: newUser._id });
  if (existing) return existing;

  const rewardedCount = await Referral.countDocuments({
    referrer: referrer._id,
    status: "rewarded",
  });
  if (rewardedCount >= Number(settings.maxRewardsPerReferrer || 25)) {
    return null;
  }

  const referrerReward = Math.max(0, Number(settings.referrerRewardAmount || 0));
  const refereeReward = Math.max(0, Number(settings.refereeRewardAmount || 0));

  const referral = await Referral.create({
    referrer: referrer._id,
    referee: newUser._id,
    referralCodeUsed: cleanCode,
    status: "pending",
    referrerReward,
    refereeReward,
  });

  await User.findByIdAndUpdate(newUser._id, {
    $set: { referredBy: referrer._id },
  });

  if (refereeReward > 0) {
    await creditWallet({
      userId: newUser._id,
      amount: refereeReward,
      description: `Welcome referral bonus (code ${cleanCode})`,
    });
  }

  return referral;
};

export const evaluateReferralOrderQualification = ({
  referral,
  order,
  settings,
}) => {
  if (!settings || settings.isEnabled === false) return false;
  if (!referral || referral.status !== "pending") return false;
  if (!order) return false;
  if (
    order.orderStatus === "cancelled" ||
    order.paymentStatus === "failed" ||
    order.paymentStatus === "refunded"
  ) {
    return false;
  }

  const trigger = settings.rewardTriggerStatus || "delivered";
  const statusMatches =
    trigger === "confirmed"
      ? ["confirmed", "shipped", "out_for_delivery", "delivered"].includes(
          order.orderStatus,
        )
      : order.orderStatus === "delivered";

  if (!statusMatches) return false;

  const minOrder = Math.max(0, Number(settings.minQualifyingOrderAmount || 0));
  if (Number(order.totalAmount || 0) < minOrder) return false;

  return true;
};

export const processReferralRewardForOrder = async (order) => {
  if (!order?.user || !order?._id) return null;

  const settings = await ReferralSettings.getSettings();
  const referral = await Referral.findOne({
    referee: order.user,
    status: "pending",
  });

  if (
    !evaluateReferralOrderQualification({
      referral,
      order,
      settings,
    })
  ) {
    return null;
  }

  const rewardedCount = await Referral.countDocuments({
    referrer: referral.referrer,
    status: "rewarded",
  });
  if (rewardedCount >= Number(settings.maxRewardsPerReferrer || 25)) {
    return null;
  }

  const updatedReferral = await Referral.findOneAndUpdate(
    { _id: referral._id, status: "pending" },
    {
      $set: {
        status: "rewarded",
        qualifyingOrder: order._id,
        rewardedAt: new Date(),
      },
    },
    { new: true },
  );

  if (!updatedReferral) return null;

  const payout = Math.max(
    0,
    Number(updatedReferral.referrerReward || settings.referrerRewardAmount || 0),
  );

  if (payout > 0) {
    await creditWallet({
      userId: updatedReferral.referrer,
      amount: payout,
      orderId: order._id,
      description: `Referral reward earned (order #${String(order._id).slice(-8).toUpperCase()})`,
    });
  }

  return updatedReferral;
};
