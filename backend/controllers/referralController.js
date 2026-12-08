import User from "../models/User.js";
import Referral from "../models/Referral.js";
import ReferralSettings from "../models/ReferralSettings.js";
import { ensureUserReferralCode } from "../services/referralService.js";

const maskName = (name = "") => {
  const clean = String(name || "").trim();
  if (!clean) return "Friend";
  if (clean.length <= 2) return `${clean[0]}*`;
  return `${clean.slice(0, 2)}${"*".repeat(Math.min(5, clean.length - 2))}`;
};

export const getMyReferrals = async (req, res) => {
  try {
    const userId = req.user.id;
    const [referralCode, settings, referrals] = await Promise.all([
      ensureUserReferralCode(userId),
      ReferralSettings.getSettings(),
      Referral.find({ referrer: userId })
        .populate("referee", "name createdAt")
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const pendingCount = referrals.filter((r) => r.status === "pending").length;
    const rewardedCount = referrals.filter((r) => r.status === "rewarded").length;
    const totalEarned = referrals
      .filter((r) => r.status === "rewarded")
      .reduce((sum, r) => sum + Number(r.referrerReward || 0), 0);

    return res.status(200).json({
      success: true,
      referralCode,
      stats: {
        totalInvited: referrals.length,
        pendingCount,
        rewardedCount,
        totalEarned: Math.round(totalEarned * 100) / 100,
      },
      settings: {
        isEnabled: settings.isEnabled,
        referrerRewardAmount: settings.referrerRewardAmount,
        refereeRewardAmount: settings.refereeRewardAmount,
        minQualifyingOrderAmount: settings.minQualifyingOrderAmount,
        rewardTriggerStatus: settings.rewardTriggerStatus,
      },
      referrals: referrals.map((r) => ({
        _id: r._id,
        friendName: maskName(r.referee?.name),
        status: r.status,
        referrerReward: r.referrerReward,
        createdAt: r.createdAt,
        rewardedAt: r.rewardedAt,
      })),
    });
  } catch (error) {
    console.error("Get My Referrals Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch referral details",
    });
  }
};

export const validateReferralCode = async (req, res) => {
  try {
    const cleanCode = String(req.params.code || "").trim().toUpperCase();
    if (!cleanCode) {
      return res.status(400).json({ valid: false, message: "Referral code is required" });
    }

    const settings = await ReferralSettings.getSettings();
    if (!settings.isEnabled) {
      return res.status(200).json({
        valid: false,
        message: "Referral program is currently paused",
      });
    }

    const referrer = await User.findOne({ referralCode: cleanCode }).select("name");
    if (!referrer) {
      return res.status(404).json({
        valid: false,
        message: "Invalid referral code",
      });
    }

    return res.status(200).json({
      valid: true,
      referralCode: cleanCode,
      referrerName: referrer.name?.split(" ")[0] || "A friend",
      refereeRewardAmount: settings.refereeRewardAmount,
      minQualifyingOrderAmount: settings.minQualifyingOrderAmount,
    });
  } catch (error) {
    console.error("Validate Referral Code Error:", error);
    return res.status(500).json({
      valid: false,
      message: "Failed to validate referral code",
    });
  }
};

export const getAdminReferrals = async (req, res) => {
  try {
    const [settings, referrals] = await Promise.all([
      ReferralSettings.getSettings(),
      Referral.find({})
        .populate("referrer", "name email referralCode")
        .populate("referee", "name email")
        .populate("qualifyingOrder", "totalAmount orderStatus")
        .sort({ createdAt: -1 })
        .limit(200)
        .lean(),
    ]);

    const rewardedCount = referrals.filter((r) => r.status === "rewarded").length;
    const pendingCount = referrals.filter((r) => r.status === "pending").length;
    const totalRewardsIssued = referrals
      .filter((r) => r.status === "rewarded")
      .reduce(
        (sum, r) =>
          sum + Number(r.referrerReward || 0) + Number(r.refereeReward || 0),
        0,
      );

    return res.status(200).json({
      success: true,
      settings,
      kpis: {
        totalReferrals: referrals.length,
        rewardedCount,
        pendingCount,
        totalRewardsIssued: Math.round(totalRewardsIssued * 100) / 100,
      },
      referrals,
    });
  } catch (error) {
    console.error("Get Admin Referrals Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch admin referrals",
    });
  }
};

export const updateAdminReferralSettings = async (req, res) => {
  try {
    const settings = await ReferralSettings.getSettings();
    const {
      isEnabled,
      referrerRewardAmount,
      refereeRewardAmount,
      minQualifyingOrderAmount,
      maxRewardsPerReferrer,
      rewardTriggerStatus,
    } = req.body;

    if (isEnabled !== undefined) settings.isEnabled = Boolean(isEnabled);
    if (referrerRewardAmount !== undefined) {
      settings.referrerRewardAmount = Math.max(0, Number(referrerRewardAmount));
    }
    if (refereeRewardAmount !== undefined) {
      settings.refereeRewardAmount = Math.max(0, Number(refereeRewardAmount));
    }
    if (minQualifyingOrderAmount !== undefined) {
      settings.minQualifyingOrderAmount = Math.max(
        0,
        Number(minQualifyingOrderAmount),
      );
    }
    if (maxRewardsPerReferrer !== undefined) {
      settings.maxRewardsPerReferrer = Math.max(1, Number(maxRewardsPerReferrer));
    }
    if (["confirmed", "delivered"].includes(rewardTriggerStatus)) {
      settings.rewardTriggerStatus = rewardTriggerStatus;
    }

    await settings.save();

    return res.status(200).json({
      success: true,
      message: "Referral settings updated",
      settings,
    });
  } catch (error) {
    console.error("Update Referral Settings Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to update referral settings",
    });
  }
};
