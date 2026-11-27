import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { isStaffRole, resolveEffectivePermissions } from "../config/permissions.js";
import {
  buildOtpAuthUrl,
  generateBackupCodes,
  generateBase32Secret,
  hashBackupCode,
  verifyTotpToken,
} from "../utils/totpHelper.js";
import { logAudit } from "../utils/auditLogger.js";
import { createAdminSession } from "../utils/sessionHelper.js";

export const setupTwoFactor = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const secret = generateBase32Secret(20);
    user.twoFactorPendingSecret = secret;
    await user.save();

    const otpauthUrl = buildOtpAuthUrl({
      secret,
      accountName: user.email || user.phone || user.name,
    });

    return res.status(200).json({
      success: true,
      secret,
      otpauthUrl,
    });
  } catch (error) {
    console.error("2FA Setup Error:", error);
    return res.status(500).json({ success: false, message: "Failed to initialize 2FA setup" });
  }
};

export const enableTwoFactor = async (req, res) => {
  try {
    const { code } = req.body || {};
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (!user.twoFactorPendingSecret) {
      return res.status(400).json({
        success: false,
        message: "No pending 2FA setup found. Please start setup again.",
      });
    }

    if (!verifyTotpToken(user.twoFactorPendingSecret, code)) {
      return res.status(400).json({
        success: false,
        message: "Invalid 6-digit verification code",
      });
    }

    const { plain, hashed } = generateBackupCodes(8);
    user.twoFactorSecret = user.twoFactorPendingSecret;
    user.twoFactorPendingSecret = null;
    user.twoFactorEnabled = true;
    user.twoFactorBackupCodes = hashed;
    user.twoFactorEnabledAt = new Date();
    await user.save();

    await logAudit({
      req,
      actor: user,
      action: "2FA_ENABLED",
      module: "security",
      targetType: "User",
      targetId: user._id,
      targetLabel: user.email || user.name,
    });

    return res.status(200).json({
      success: true,
      message: "Two-factor authentication enabled successfully",
      backupCodes: plain,
    });
  } catch (error) {
    console.error("2FA Enable Error:", error);
    return res.status(500).json({ success: false, message: "Failed to enable 2FA" });
  }
};

export const disableTwoFactor = async (req, res) => {
  try {
    const { password, code } = req.body || {};
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (!user.twoFactorEnabled) {
      return res.status(400).json({ success: false, message: "2FA is not enabled" });
    }

    if (password && user.password) {
      const ok = await bcrypt.compare(String(password), user.password);
      if (!ok) {
        return res.status(401).json({ success: false, message: "Incorrect password" });
      }
    } else if (code) {
      if (!verifyTotpToken(user.twoFactorSecret, code)) {
        return res.status(401).json({ success: false, message: "Invalid 2FA code" });
      }
    } else {
      return res.status(400).json({
        success: false,
        message: "Current password or 2FA code is required to disable 2FA",
      });
    }

    user.twoFactorEnabled = false;
    user.twoFactorSecret = null;
    user.twoFactorPendingSecret = null;
    user.twoFactorBackupCodes = [];
    user.twoFactorEnabledAt = null;
    await user.save();

    await logAudit({
      req,
      actor: user,
      action: "2FA_DISABLED",
      module: "security",
      targetType: "User",
      targetId: user._id,
      targetLabel: user.email || user.name,
    });

    return res.status(200).json({
      success: true,
      message: "Two-factor authentication disabled",
    });
  } catch (error) {
    console.error("2FA Disable Error:", error);
    return res.status(500).json({ success: false, message: "Failed to disable 2FA" });
  }
};

export const regenerateBackupCodes = async (req, res) => {
  try {
    const { code } = req.body || {};
    const user = await User.findById(req.user.id);
    if (!user || !user.twoFactorEnabled) {
      return res.status(400).json({ success: false, message: "2FA is not enabled" });
    }

    if (!verifyTotpToken(user.twoFactorSecret, code)) {
      return res.status(401).json({ success: false, message: "Invalid 2FA code" });
    }

    const { plain, hashed } = generateBackupCodes(8);
    user.twoFactorBackupCodes = hashed;
    await user.save();

    return res.status(200).json({
      success: true,
      message: "New backup codes generated",
      backupCodes: plain,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to regenerate backup codes" });
  }
};

export const verifyTwoFactorLogin = async (req, res) => {
  try {
    const { tempToken, code } = req.body || {};
    if (!tempToken || !code) {
      return res.status(400).json({
        success: false,
        message: "Verification token and code are required",
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(tempToken, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({
        success: false,
        message: "2FA session expired. Please sign in again.",
      });
    }

    if (decoded.purpose !== "2fa_login") {
      return res.status(401).json({ success: false, message: "Invalid 2FA token" });
    }

    const user = await User.findById(decoded.id);
    if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) {
      return res.status(401).json({ success: false, message: "Invalid 2FA state" });
    }

    if (user.accountStatus === "suspended") {
      return res.status(403).json({ success: false, message: "Account suspended" });
    }

    let verified = verifyTotpToken(user.twoFactorSecret, code);
    let usedBackup = false;

    if (!verified && Array.isArray(user.twoFactorBackupCodes) && user.twoFactorBackupCodes.length > 0) {
      const hashedInput = hashBackupCode(code);
      const idx = user.twoFactorBackupCodes.indexOf(hashedInput);
      if (idx !== -1) {
        verified = true;
        usedBackup = true;
        user.twoFactorBackupCodes.splice(idx, 1);
      }
    }

    if (!verified) {
      return res.status(401).json({
        success: false,
        message: "Invalid 2FA or backup code",
      });
    }

    if (typeof user.recordLogin === "function") {
      await user.recordLogin();
    } else {
      user.lastLoginAt = new Date();
      await user.save();
    }

    const effectivePermissions = resolveEffectivePermissions(user);
    const jti = await createAdminSession({
      user,
      req,
      expiresInMs: 7 * 24 * 60 * 60 * 1000,
    });

    await logAudit({
      req,
      actor: user,
      action: "STAFF_LOGIN_2FA",
      module: "sessions",
      targetType: "User",
      targetId: user._id,
      targetLabel: user.email || user.name,
      changes: { usedBackupCode: usedBackup },
    });

    const token = jwt.sign(
      {
        id: user._id,
        role: user.role,
        isAdmin: isStaffRole(user.role),
        permissions: user.role === "admin" ? null : effectivePermissions,
        jti,
      },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    return res.status(200).json({
      message: "Login successful",
      usedBackupCode: usedBackup,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        permissions: user.permissions,
        effectivePermissions,
        twoFactorEnabled: Boolean(user.twoFactorEnabled),
        avatar: user.avatar,
        designation: user.designation,
        dob: user.dob,
        gender: user.gender,
        cardNumber: user.cardNumber,
      },
    });
  } catch (error) {
    console.error("2FA Verify Login Error:", error);
    return res.status(500).json({ success: false, message: "2FA verification failed" });
  }
};
