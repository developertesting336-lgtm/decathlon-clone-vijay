import mongoose from "mongoose";
import AdminSession from "../models/AdminSession.js";
import { hasPermission } from "../config/permissions.js";
import { logAudit } from "../utils/auditLogger.js";

export const getMySessions = async (req, res) => {
  try {
    const sessions = await AdminSession.find({
      user: req.user.id,
      expiresAt: { $gt: new Date() },
    })
      .sort({ isActive: -1, lastActiveAt: -1 })
      .limit(30)
      .lean();

    const mapped = sessions.map((s) => ({
      ...s,
      isCurrent: Boolean(req.user.jti && s.tokenId === req.user.jti),
    }));

    return res.status(200).json({ success: true, sessions: mapped });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch your sessions",
    });
  }
};

export const getAllActiveSessions = async (req, res) => {
  try {
    const includeRevoked = req.query.includeRevoked === "true";
    const filter = { expiresAt: { $gt: new Date() } };
    if (!includeRevoked) {
      filter.isActive = true;
    }

    const sessions = await AdminSession.find(filter)
      .populate("user", "name email role designation accountStatus")
      .populate("revokedBy", "name email")
      .sort({ isActive: -1, lastActiveAt: -1 })
      .limit(200)
      .lean();

    const mapped = sessions.map((s) => ({
      ...s,
      isCurrent: Boolean(req.user.jti && s.tokenId === req.user.jti),
    }));

    return res.status(200).json({ success: true, sessions: mapped });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch active sessions",
    });
  }
};

export const revokeSession = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { reason } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(sessionId)) {
      return res.status(400).json({ success: false, message: "Invalid session ID" });
    }

    const session = await AdminSession.findById(sessionId).populate("user", "name email");
    if (!session) {
      return res.status(404).json({ success: false, message: "Session not found" });
    }

    const isOwn = String(session.user?._id || session.user) === String(req.user.id);
    if (!isOwn && !hasPermission(req.user, "sessions", "revoke")) {
      return res.status(403).json({
        success: false,
        message: "Access denied: requires 'sessions:revoke' permission",
      });
    }

    if (!session.isActive) {
      return res.status(200).json({ success: true, message: "Session already revoked" });
    }

    session.isActive = false;
    session.revokedAt = new Date();
    session.revokedBy = req.user.id;
    session.revokeReason = String(reason || (isOwn ? "Signed out by user" : "Forced logout by administrator"));
    await session.save();

    await logAudit({
      req,
      action: isOwn ? "SESSION_LOGOUT" : "SESSION_FORCED_LOGOUT",
      module: "sessions",
      targetType: "AdminSession",
      targetId: session._id,
      targetLabel: session.user?.email || String(session.user?._id || ""),
      changes: {
        deviceLabel: session.deviceLabel,
        ipAddress: session.ipAddress,
        reason: session.revokeReason,
      },
    });

    return res.status(200).json({
      success: true,
      message: isOwn ? "Session signed out" : "Session terminated (forced logout)",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to revoke session",
    });
  }
};

export const revokeAllUserSessions = async (req, res) => {
  try {
    const { userId } = req.params;
    const { reason } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID" });
    }

    const result = await AdminSession.updateMany(
      { user: userId, isActive: true },
      {
        $set: {
          isActive: false,
          revokedAt: new Date(),
          revokedBy: req.user.id,
          revokeReason: String(reason || "All sessions terminated by administrator"),
        },
      }
    );

    await logAudit({
      req,
      action: "USER_ALL_SESSIONS_REVOKED",
      module: "sessions",
      targetType: "User",
      targetId: userId,
      changes: {
        revokedCount: result.modifiedCount || 0,
        reason: reason || "All sessions terminated by administrator",
      },
    });

    return res.status(200).json({
      success: true,
      revokedCount: result.modifiedCount || 0,
      message: `Terminated ${result.modifiedCount || 0} active session(s)`,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to revoke user sessions",
    });
  }
};

export const logoutCurrentSession = async (req, res) => {
  try {
    if (req.user?.jti) {
      await AdminSession.updateOne(
        { tokenId: req.user.jti, isActive: true },
        {
          $set: {
            isActive: false,
            revokedAt: new Date(),
            revokedBy: req.user.id,
            revokeReason: "User logged out",
          },
        }
      );
    }
    return res.status(200).json({ success: true, message: "Logged out" });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to logout session" });
  }
};
