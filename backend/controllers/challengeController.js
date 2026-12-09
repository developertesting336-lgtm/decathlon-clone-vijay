import mongoose from "mongoose";
import Challenge, { slugifyChallenge, METRIC_LABELS } from "../models/Challenge.js";
import ChallengeParticipation from "../models/ChallengeParticipation.js";
import User from "../models/User.js";
import { getVerifiedUserFromRequest } from "../middleware/authMiddleware.js";
import { getSingleImageUrl } from "../utils/uploadToCloudinary.js";

const MAX_LOG_PER_SUBMISSION = {
  distance_km: 200,
  workouts: 20,
  minutes: 600,
  steps: 100000,
};

export const computeChallengeStatus = (challenge, now = new Date()) => {
  const start = new Date(challenge.startDate);
  const end = new Date(challenge.endDate);
  if (now < start) return "upcoming";
  if (now > end) return "completed";
  return "active";
};

const findChallengeByIdOrSlug = async (idOrSlug) => {
  if (mongoose.Types.ObjectId.isValid(idOrSlug)) {
    const byId = await Challenge.findById(idOrSlug).lean();
    if (byId) return byId;
  }
  return Challenge.findOne({ slug: slugifyChallenge(idOrSlug) }).lean();
};

/**
 * GET /api/challenges
 */
export const getChallenges = async (req, res) => {
  try {
    const { sport, status } = req.query;
    const query = { isActive: true };
    if (sport && String(sport).trim() && String(sport).toLowerCase() !== "all") {
      query.sport = new RegExp(`^${String(sport).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    }

    const challenges = await Challenge.find(query)
      .sort({ startDate: -1, createdAt: -1 })
      .lean();

    const challengeIds = challenges.map((c) => c._id);
    const [participantCounts, authUser] = await Promise.all([
      ChallengeParticipation.aggregate([
        { $match: { challengeId: { $in: challengeIds } } },
        {
          $group: {
            _id: "$challengeId",
            participants: { $sum: 1 },
            completions: { $sum: { $cond: ["$completed", 1, 0] } },
          },
        },
      ]),
      Promise.resolve(getVerifiedUserFromRequest(req)),
    ]);

    const countMap = new Map(
      participantCounts.map((r) => [String(r._id), r])
    );

    let userParticipationMap = new Map();
    if (authUser?.id) {
      const userParts = await ChallengeParticipation.find({
        challengeId: { $in: challengeIds },
        userId: authUser.id,
      }).lean();
      userParticipationMap = new Map(
        userParts.map((p) => [String(p.challengeId), p])
      );
    }

    const now = new Date();
    let enriched = challenges.map((c) => {
      const counts = countMap.get(String(c._id));
      const userPart = userParticipationMap.get(String(c._id)) || null;
      const computedStatus = computeChallengeStatus(c, now);
      return {
        ...c,
        status: computedStatus,
        metricUnit: METRIC_LABELS[c.metricType] || c.metricType,
        participantCount: counts?.participants || 0,
        completionCount: counts?.completions || 0,
        userParticipation: userPart
          ? {
              joined: true,
              progressValue: userPart.progressValue,
              completed: userPart.completed,
              completedAt: userPart.completedAt,
            }
          : { joined: false, progressValue: 0, completed: false },
      };
    });

    if (status && ["upcoming", "active", "completed"].includes(String(status))) {
      enriched = enriched.filter((c) => c.status === status);
    }

    res.json({ success: true, challenges: enriched });
  } catch (error) {
    console.error("getChallenges error:", error);
    res.status(500).json({ success: false, message: "Failed to load challenges" });
  }
};

/**
 * GET /api/challenges/leaderboard/global
 */
export const getGlobalLeaderboard = async (req, res) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const rows = await ChallengeParticipation.aggregate([
      {
        $group: {
          _id: "$userId",
          challengesJoined: { $sum: 1 },
          challengesCompleted: { $sum: { $cond: ["$completed", 1, 0] } },
          totalProgress: { $sum: "$progressValue" },
          totalLogs: { $sum: { $size: { $ifNull: ["$logs", []] } } },
        },
      },
      {
        $sort: {
          challengesCompleted: -1,
          totalLogs: -1,
          totalProgress: -1,
        },
      },
      { $limit: limit },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "user",
        },
      },
      { $unwind: "$user" },
      {
        $project: {
          _id: 0,
          userId: "$_id",
          name: "$user.name",
          loyaltyTier: "$user.loyaltyTier",
          loyaltyPoints: "$user.loyaltyPoints",
          challengesJoined: 1,
          challengesCompleted: 1,
          totalLogs: 1,
          totalProgress: { $round: ["$totalProgress", 1] },
        },
      },
    ]);

    const leaderboard = rows.map((row, idx) => ({
      rank: idx + 1,
      ...row,
    }));

    res.json({ success: true, leaderboard });
  } catch (error) {
    console.error("getGlobalLeaderboard error:", error);
    res.status(500).json({ success: false, message: "Failed to load global leaderboard" });
  }
};

/**
 * GET /api/challenges/my/summary
 */
export const getMyChallengeSummary = async (req, res) => {
  try {
    const userId = req.user?.id;
    const participations = await ChallengeParticipation.find({ userId })
      .populate("challengeId")
      .sort({ updatedAt: -1 })
      .lean();

    const active = [];
    const badges = [];
    let totalLogs = 0;

    for (const p of participations) {
      if (!p.challengeId) continue;
      totalLogs += Array.isArray(p.logs) ? p.logs.length : 0;
      active.push({
        challengeId: p.challengeId._id,
        title: p.challengeId.title,
        slug: p.challengeId.slug,
        sport: p.challengeId.sport,
        targetValue: p.challengeId.targetValue,
        metricUnit: METRIC_LABELS[p.challengeId.metricType] || "",
        progressValue: p.progressValue,
        completed: p.completed,
      });
      if (p.completed) {
        badges.push({
          challengeId: p.challengeId._id,
          badgeName: p.challengeId.badgeName || `${p.challengeId.sport} Finisher`,
          sport: p.challengeId.sport,
          completedAt: p.completedAt,
          rewardPoints: p.challengeId.rewardPoints || 0,
        });
      }
    }

    res.json({
      success: true,
      summary: {
        joinedCount: active.length,
        completedCount: badges.length,
        totalLogs,
        badges,
        challenges: active,
      },
    });
  } catch (error) {
    console.error("getMyChallengeSummary error:", error);
    res.status(500).json({ success: false, message: "Failed to load user summary" });
  }
};

/**
 * GET /api/challenges/:id
 */
export const getChallengeById = async (req, res) => {
  try {
    const challenge = await findChallengeByIdOrSlug(req.params.id);
    if (!challenge || !challenge.isActive) {
      return res.status(404).json({ success: false, message: "Challenge not found" });
    }

    const [topRows, participantCount, authUser] = await Promise.all([
      ChallengeParticipation.find({ challengeId: challenge._id })
        .sort({ progressValue: -1, completedAt: 1, updatedAt: 1 })
        .limit(25)
        .populate("userId", "name loyaltyTier")
        .lean(),
      ChallengeParticipation.countDocuments({ challengeId: challenge._id }),
      Promise.resolve(getVerifiedUserFromRequest(req)),
    ]);

    const leaderboard = topRows.map((row, idx) => ({
      rank: idx + 1,
      userId: row.userId?._id || row.userId,
      name: row.userId?.name || "Athlete",
      loyaltyTier: row.userId?.loyaltyTier || "Bronze",
      progressValue: row.progressValue,
      completed: row.completed,
      completedAt: row.completedAt,
    }));

    let userParticipation = null;
    let userRank = null;
    if (authUser?.id) {
      const part = await ChallengeParticipation.findOne({
        challengeId: challenge._id,
        userId: authUser.id,
      }).lean();
      if (part) {
        userParticipation = part;
        const aheadCount = await ChallengeParticipation.countDocuments({
          challengeId: challenge._id,
          progressValue: { $gt: part.progressValue },
        });
        userRank = aheadCount + 1;
      }
    }

    res.json({
      success: true,
      challenge: {
        ...challenge,
        status: computeChallengeStatus(challenge),
        metricUnit: METRIC_LABELS[challenge.metricType] || challenge.metricType,
        participantCount,
      },
      leaderboard,
      userParticipation,
      userRank,
    });
  } catch (error) {
    console.error("getChallengeById error:", error);
    res.status(500).json({ success: false, message: "Failed to load challenge" });
  }
};

/**
 * POST /api/challenges/:id/join
 */
export const joinChallenge = async (req, res) => {
  try {
    const challenge = await findChallengeByIdOrSlug(req.params.id);
    if (!challenge || !challenge.isActive) {
      return res.status(404).json({ success: false, message: "Challenge not found" });
    }

    if (computeChallengeStatus(challenge) === "completed") {
      return res.status(400).json({
        success: false,
        message: "This challenge has already ended",
      });
    }

    const participation = await ChallengeParticipation.findOneAndUpdate(
      { challengeId: challenge._id, userId: req.user.id },
      { $setOnInsert: { challengeId: challenge._id, userId: req.user.id } },
      { upsert: true, new: true }
    );

    res.json({ success: true, participation });
  } catch (error) {
    console.error("joinChallenge error:", error);
    res.status(500).json({ success: false, message: "Failed to join challenge" });
  }
};

/**
 * POST /api/challenges/:id/log
 */
export const logChallengeActivity = async (req, res) => {
  try {
    const challenge = await findChallengeByIdOrSlug(req.params.id);
    if (!challenge || !challenge.isActive) {
      return res.status(404).json({ success: false, message: "Challenge not found" });
    }

    const status = computeChallengeStatus(challenge);
    if (status !== "active") {
      return res.status(400).json({
        success: false,
        message:
          status === "upcoming"
            ? "This challenge has not started yet"
            : "This challenge has already ended",
      });
    }

    const value = Number(req.body.value);
    const maxAllowed = MAX_LOG_PER_SUBMISSION[challenge.metricType] || 500;
    if (!Number.isFinite(value) || value <= 0 || value > maxAllowed) {
      return res.status(400).json({
        success: false,
        message: `Please enter a valid value between 0.1 and ${maxAllowed}`,
      });
    }

    let participation = await ChallengeParticipation.findOne({
      challengeId: challenge._id,
      userId: req.user.id,
    });
    if (!participation) {
      participation = new ChallengeParticipation({
        challengeId: challenge._id,
        userId: req.user.id,
      });
    }

    participation.logs.push({
      value: Math.round(value * 10) / 10,
      note: String(req.body.note || "").trim().slice(0, 200),
      source: "manual",
      loggedAt: new Date(),
    });
    participation.progressValue =
      Math.round((Number(participation.progressValue || 0) + value) * 10) / 10;

    let pointsAwarded = 0;
    if (
      !participation.completed &&
      participation.progressValue >= Number(challenge.targetValue)
    ) {
      participation.completed = true;
      participation.completedAt = new Date();

      if (!participation.rewardClaimed && Number(challenge.rewardPoints || 0) > 0) {
        const user = await User.findById(req.user.id);
        if (user) {
          pointsAwarded = Number(challenge.rewardPoints);
          user.loyaltyPoints = Number(user.loyaltyPoints || 0) + pointsAwarded;
          user.lifetimeLoyaltyPoints =
            Number(user.lifetimeLoyaltyPoints || 0) + pointsAwarded;
          user.recalculateLoyaltyTier();
          await user.save();
          participation.rewardClaimed = true;
        }
      }
    }

    await participation.save();

    res.json({
      success: true,
      participation,
      pointsAwarded,
    });
  } catch (error) {
    console.error("logChallengeActivity error:", error);
    res.status(500).json({ success: false, message: "Failed to log activity" });
  }
};

/**
 * GET /api/challenges/admin/all
 */
export const getAdminChallenges = async (req, res) => {
  try {
    const challenges = await Challenge.find()
      .sort({ createdAt: -1 })
      .lean();
    const counts = await ChallengeParticipation.aggregate([
      {
        $group: {
          _id: "$challengeId",
          participants: { $sum: 1 },
          completions: { $sum: { $cond: ["$completed", 1, 0] } },
        },
      },
    ]);
    const countMap = new Map(counts.map((r) => [String(r._id), r]));
    const now = new Date();
    const enriched = challenges.map((c) => ({
      ...c,
      status: computeChallengeStatus(c, now),
      participantCount: countMap.get(String(c._id))?.participants || 0,
      completionCount: countMap.get(String(c._id))?.completions || 0,
    }));
    res.json({ success: true, challenges: enriched });
  } catch (error) {
    console.error("getAdminChallenges error:", error);
    res.status(500).json({ success: false, message: "Failed to load challenges" });
  }
};

/**
 * POST /api/challenges
 */
export const createChallenge = async (req, res) => {
  try {
    const title = String(req.body.title || "").trim();
    const sport = String(req.body.sport || "").trim();
    if (!title || !sport) {
      return res.status(400).json({
        success: false,
        message: "Title and sport are required",
      });
    }

    const startDate = new Date(req.body.startDate);
    const endDate = new Date(req.body.endDate);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      return res.status(400).json({
        success: false,
        message: "Valid startDate and endDate (endDate > startDate) are required",
      });
    }

    const slug = slugifyChallenge(req.body.slug || title);
    const exists = await Challenge.findOne({ slug });
    if (exists) {
      return res.status(409).json({
        success: false,
        message: `Challenge with slug "${slug}" already exists`,
      });
    }

    const bannerImage = req.file
      ? await getSingleImageUrl(req.file, "challenges")
      : String(req.body.bannerImage || "").trim();

    const challenge = await Challenge.create({
      title,
      slug,
      description: String(req.body.description || "").trim(),
      sport,
      bannerImage,
      metricType: req.body.metricType || "distance_km",
      targetValue: Math.max(1, Number(req.body.targetValue || 1)),
      startDate,
      endDate,
      rewardPoints: Math.max(0, Number(req.body.rewardPoints ?? 100)),
      badgeName: String(req.body.badgeName || "").trim(),
      isActive: req.body.isActive !== "false" && req.body.isActive !== false,
    });

    res.status(201).json({ success: true, challenge });
  } catch (error) {
    console.error("createChallenge error:", error);
    res.status(500).json({ success: false, message: error.message || "Failed to create challenge" });
  }
};

/**
 * PUT /api/challenges/:id
 */
export const updateChallenge = async (req, res) => {
  try {
    const challenge = await Challenge.findById(req.params.id);
    if (!challenge) {
      return res.status(404).json({ success: false, message: "Challenge not found" });
    }

    if (req.body.title !== undefined) challenge.title = String(req.body.title).trim() || challenge.title;
    if (req.body.description !== undefined) challenge.description = String(req.body.description).trim();
    if (req.body.sport !== undefined) challenge.sport = String(req.body.sport).trim() || challenge.sport;
    if (req.body.metricType !== undefined) challenge.metricType = req.body.metricType;
    if (req.body.targetValue !== undefined) challenge.targetValue = Math.max(1, Number(req.body.targetValue || 1));
    if (req.body.startDate !== undefined) challenge.startDate = new Date(req.body.startDate);
    if (req.body.endDate !== undefined) challenge.endDate = new Date(req.body.endDate);
    if (req.body.rewardPoints !== undefined) challenge.rewardPoints = Math.max(0, Number(req.body.rewardPoints || 0));
    if (req.body.badgeName !== undefined) challenge.badgeName = String(req.body.badgeName).trim();
    if (req.body.isActive !== undefined) {
      challenge.isActive = req.body.isActive === true || req.body.isActive === "true";
    }
    if (req.file) {
      challenge.bannerImage = await getSingleImageUrl(req.file, "challenges");
    } else if (req.body.bannerImage !== undefined) {
      challenge.bannerImage = String(req.body.bannerImage).trim();
    }

    await challenge.save();
    res.json({ success: true, challenge });
  } catch (error) {
    console.error("updateChallenge error:", error);
    res.status(500).json({ success: false, message: error.message || "Failed to update challenge" });
  }
};

/**
 * DELETE /api/challenges/:id
 */
export const deleteChallenge = async (req, res) => {
  try {
    const deleted = await Challenge.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: "Challenge not found" });
    }
    await ChallengeParticipation.deleteMany({ challengeId: deleted._id });
    res.json({ success: true, message: "Challenge deleted" });
  } catch (error) {
    console.error("deleteChallenge error:", error);
    res.status(500).json({ success: false, message: "Failed to delete challenge" });
  }
};
