import mongoose from "mongoose";
import crypto from "crypto";
import User from "../models/User.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { getSingleImageUrl } from "../utils/uploadToCloudinary.js";
import { sendEmail } from "../utils/emailService.js";
import { logAudit } from "../utils/auditLogger.js";
import { createAdminSession } from "../utils/sessionHelper.js";
import AdminSession from "../models/AdminSession.js";
import {
  ADMIN_STAFF_ROLES,
  ALL_USER_ROLES,
  PERMISSION_CATALOG,
  ROLE_LABELS,
  ROLE_PRESETS,
  isStaffRole,
  resolveEffectivePermissions,
  sanitizePermissions,
} from "../config/permissions.js";

const hashToken = (token) =>
  crypto.createHash("sha256").update(String(token)).digest("hex");

const buildInviteUrl = (rawToken) => {
  const baseUrl = (process.env.ADMIN_URL || "http://localhost:3001").replace(/\/+$/, "");
  return `${baseUrl}/accept-invite/${rawToken}`;
};

const sendStaffInviteEmail = async ({ email, name, role, inviteUrl }) => {
  const roleLabel = ROLE_LABELS[role] || role;
  await sendEmail({
    to: email,
    subject: `You're invited to Decathlon Admin as ${roleLabel}`,
    text: `Hi ${name},\n\nYou have been invited to join the Decathlon Admin Portal as ${roleLabel}.\n\nAccept your invitation and set your password here (valid for 72 hours):\n${inviteUrl}\n\nIf you did not expect this invitation, you can ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #0f172a;">
        <h2 style="color: #0082c3;">Decathlon Admin Portal Invitation</h2>
        <p>Hi <strong>${name}</strong>,</p>
        <p>You have been invited to join the Decathlon Admin Portal with the role <strong>${roleLabel}</strong>.</p>
        <p style="margin: 24px 0;">
          <a href="${inviteUrl}" style="background: #0082c3; color: #fff; padding: 12px 20px; border-radius: 6px; text-decoration: none; font-weight: 600;">
            Accept Invitation &amp; Set Password
          </a>
        </p>
        <p style="font-size: 13px; color: #64748b;">This link expires in 72 hours. If the button does not work, copy and paste this URL:<br/>${inviteUrl}</p>
      </div>
    `,
  });
};

const registerUser = async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;

    if (!name || !password || (!email && !phone)) {
      return res.status(400).json({
        message: "Name, password and email or phone are required",
      });
    }

    const normalizedEmail = email?.trim().toLowerCase();
    const normalizedPhone = phone?.trim();

    const query = normalizedEmail
      ? { email: normalizedEmail }
      : { phone: normalizedPhone };

    const existingUser = await User.findOne(query);

    if (existingUser) {
      return res.status(400).json({
        message: "User already exists",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail || undefined,
      phone: normalizedPhone || undefined,
      password: hashedPassword,
      role: "user",
    });

    res.status(201).json({
      message: "User registered successfully",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Register User Error:", error);
    res.status(500).json({
      message: error.message,
    });
  }
};

const loginUser = async (req, res) => {
  try {
    const { email, phone, password } = req.body;

    if ((!email && !phone) || !password) {
      return res.status(400).json({
        message: "Email or phone and password are required",
      });
    }

    const normalizedEmail = email?.trim().toLowerCase();
    const normalizedPhone = phone?.trim();

    const query = normalizedEmail
      ? { email: normalizedEmail }
      : { phone: normalizedPhone };

    const user = await User.findOne(query);

    if (!user) {
      return res.status(401).json({
        message: "Invalid email/phone or password",
      });
    }

    if (user.accountStatus === "suspended") {
      return res.status(403).json({
        message: user.suspendedReason
          ? `Account suspended: ${user.suspendedReason}`
          : "Your account has been suspended. Please contact an administrator.",
      });
    }

    if (user.accountStatus === "invited") {
      return res.status(403).json({
        message: "Your invitation is pending. Please accept your invite link to set a password first.",
      });
    }

    if (!user.password) {
      return res.status(401).json({
        message: "This account uses Google Sign-In. Please login with Google.",
      });
    }

    const isPasswordMatch = await bcrypt.compare(password, user.password);

    if (!isPasswordMatch) {
      return res.status(401).json({
        message: "Invalid email/phone or password",
      });
    }

    if (isStaffRole(user.role) && user.twoFactorEnabled && user.twoFactorSecret) {
      const tempToken = jwt.sign(
        {
          id: user._id,
          purpose: "2fa_login",
        },
        process.env.JWT_SECRET,
        { expiresIn: "5m" }
      );

      return res.status(200).json({
        requires2FA: true,
        tempToken,
        message: "Two-factor authentication code required",
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      });
    }

    if (typeof user.recordLogin === "function") {
      await user.recordLogin();
    } else {
      user.lastLoginAt = new Date();
      await user.save();
    }

    const effectivePermissions = resolveEffectivePermissions(user);

    let jti;
    if (isStaffRole(user.role)) {
      jti = await createAdminSession({
        user,
        req,
        expiresInMs: 24 * 60 * 60 * 1000,
      });
      await logAudit({
        req,
        actor: user,
        action: "STAFF_LOGIN",
        module: "sessions",
        targetType: "User",
        targetId: user._id,
        targetLabel: user.email || user.name,
      });
    }

    const token = jwt.sign(
      {
        id: user._id,
        role: user.role,
        permissions: effectivePermissions,
        ...(jti ? { jti } : {}),
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "1d",
      }
    );

    res.status(200).json({
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        designation: user.designation,
        permissions: effectivePermissions,
      },
    });
  } catch (error) {
    console.error("Login User Error:", error);
    res.status(500).json({
      message: error.message,
    });
  }
};

const getAllUsers = async (req, res) => {
  try {
    const users = await User.find({}).select("-password").sort({ createdAt: -1 });
    const enriched = users.map((u) => ({
      ...u.toObject(),
      effectivePermissions: resolveEffectivePermissions(u),
    }));

    res.status(200).json({
      users: enriched,
    });
  } catch (error) {
    console.error("Get All Users Error:", error);
    res.status(500).json({
      message: error.message,
    });
  }
};

const getAdminProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select(
      "-password -inviteTokenHash -twoFactorSecret -twoFactorPendingSecret -twoFactorBackupCodes"
    );

    if (!user) {
      return res.status(404).json({
        message: "Admin profile not found",
      });
    }

    res.status(200).json({
      success: true,
      user: {
        ...user.toObject(),
        effectivePermissions: resolveEffectivePermissions(user),
      },
    });
  } catch (error) {
    console.error("Get Admin Profile Error:", error);
    res.status(500).json({
      message: error.message,
    });
  }
};

const updateAdminProfile = async (req, res) => {
  try {
    const { name, email, phone, avatar, designation } = req.body;
    const user = await User.findById(req.user.id);

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    const normalizedEmail = email ? email.trim().toLowerCase() : undefined;
    const normalizedPhone = phone ? phone.trim() : undefined;

    if (normalizedEmail || normalizedPhone) {
      const conflictQuery = [];
      if (normalizedEmail) conflictQuery.push({ email: normalizedEmail });
      if (normalizedPhone) conflictQuery.push({ phone: normalizedPhone });

      const existingUser = await User.findOne({
        $or: conflictQuery,
        _id: { $ne: user._id },
      });

      if (existingUser) {
        if (existingUser.email === normalizedEmail) {
          return res.status(400).json({
            message: "Email is already in use by another account",
          });
        }
        if (existingUser.phone === normalizedPhone) {
          return res.status(400).json({
            message: "Phone number is already in use by another account",
          });
        }
      }
    }

    if (name) user.name = name.trim();
    if (normalizedEmail !== undefined) user.email = normalizedEmail;
    if (normalizedPhone !== undefined) user.phone = normalizedPhone;
    if (designation !== undefined) user.designation = designation;

    if (req.file) {
      try {
        const uploadedAvatar = await getSingleImageUrl(
          req.file,
          "decathlon/avatars"
        );
        if (uploadedAvatar) {
          user.avatar = uploadedAvatar;
        }
      } catch (uploadErr) {
        console.warn("Avatar Cloudinary upload error:", uploadErr.message);
      }
    } else if (avatar !== undefined) {
      user.avatar = avatar;
    }

    await user.save();

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        avatar: user.avatar,
        designation: user.designation,
        permissions: resolveEffectivePermissions(user),
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    });
  } catch (error) {
    console.error("Update Admin Profile Error:", error);
    res.status(500).json({
      message: error.message,
    });
  }
};

const changeAdminPassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        message: "Both current password and new password are required",
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        message: "New password must be at least 6 characters long",
      });
    }

    const user = await User.findById(req.user.id);

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    if (!user.password) {
      return res.status(400).json({
        message: "This account does not have a password set",
      });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);

    if (!isMatch) {
      return res.status(400).json({
        message: "Current password does not match",
      });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.status(200).json({
      success: true,
      message: "Password changed successfully",
    });
  } catch (error) {
    console.error("Change Password Error:", error);
    res.status(500).json({
      message: error.message,
    });
  }
};

const getRoleConfig = async (req, res) => {
  return res.status(200).json({
    success: true,
    roles: ADMIN_STAFF_ROLES,
    allRoles: ALL_USER_ROLES,
    roleLabels: ROLE_LABELS,
    permissionCatalog: PERMISSION_CATALOG,
    rolePresets: ROLE_PRESETS,
  });
};

const createStaffUser = async (req, res) => {
  try {
    const { name, email, phone, password, role, designation, permissions } =
      req.body || {};

    if (!name?.trim() || !password || (!email?.trim() && !phone?.trim())) {
      return res.status(400).json({
        success: false,
        message: "Name, password, and email or phone are required",
      });
    }

    const targetRole = String(role || "").trim().toLowerCase();
    if (!ADMIN_STAFF_ROLES.includes(targetRole)) {
      return res.status(400).json({
        success: false,
        message: `Role must be one of: ${ADMIN_STAFF_ROLES.join(", ")}`,
      });
    }

    const normalizedEmail = email?.trim().toLowerCase();
    const normalizedPhone = phone?.trim();
    const conflictQuery = [];
    if (normalizedEmail) conflictQuery.push({ email: normalizedEmail });
    if (normalizedPhone) conflictQuery.push({ phone: normalizedPhone });

    const existing = await User.findOne({ $or: conflictQuery });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: "An account with this email or phone already exists",
      });
    }

    const hashedPassword = await bcrypt.hash(String(password), 10);
    const cleanPermissions =
      targetRole === "admin" ? null : sanitizePermissions(permissions);

    const created = await User.create({
      name: name.trim(),
      email: normalizedEmail || undefined,
      phone: normalizedPhone || undefined,
      password: hashedPassword,
      role: targetRole,
      designation:
        designation?.trim() || `${ROLE_LABELS[targetRole] || "Staff"} Member`,
      permissions: cleanPermissions,
    });

    const userObj = created.toObject();
    delete userObj.password;
    userObj.effectivePermissions = resolveEffectivePermissions(created);

    return res.status(201).json({
      success: true,
      message: `${ROLE_LABELS[targetRole]} account created successfully`,
      user: userObj,
    });
  } catch (error) {
    console.error("Create Staff User Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to create staff user",
    });
  }
};

const updateUserRoleAndPermissions = async (req, res) => {
  try {
    const { userId } = req.params;
    const { role, permissions, designation } = req.body || {};

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    const user = await User.findById(userId).select("-password");
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const beforeState = {
      role: user.role,
      designation: user.designation,
      permissions: user.permissions,
    };

    if (role !== undefined) {
      const targetRole = String(role).trim().toLowerCase();
      if (!ALL_USER_ROLES.includes(targetRole)) {
        return res.status(400).json({
          success: false,
          message: `Invalid role. Must be one of: ${ALL_USER_ROLES.join(", ")}`,
        });
      }

      if (
        String(user._id) === String(req.user?.id || req.user?._id) &&
        targetRole !== "admin"
      ) {
        return res.status(400).json({
          success: false,
          message: "You cannot demote your own Admin account",
        });
      }

      user.role = targetRole;
      if (!designation && targetRole !== "user") {
        user.designation = ROLE_LABELS[targetRole] || user.designation;
      }
    }

    if (designation !== undefined) {
      user.designation = String(designation || "").trim();
    }

    if (permissions !== undefined) {
      user.permissions =
        permissions === null || user.role === "admin" || user.role === "user"
          ? null
          : sanitizePermissions(permissions);
    }

    await user.save();

    await logAudit({
      req,
      action: "ROLE_PERMISSIONS_UPDATED",
      module: "users",
      targetType: "User",
      targetId: user._id,
      targetLabel: user.email || user.name,
      changes: {
        before: beforeState,
        after: {
          role: user.role,
          designation: user.designation,
          permissions: user.permissions,
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: "Role & permissions updated successfully",
      user: {
        ...user.toObject(),
        effectivePermissions: resolveEffectivePermissions(user),
      },
    });
  } catch (error) {
    console.error("Update User Role Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to update role & permissions",
    });
  }
};

const inviteStaffMember = async (req, res) => {
  try {
    const { name, email, role, permissions, designation } = req.body || {};
    const normalizedEmail = email?.trim().toLowerCase();

    if (!name?.trim() || !normalizedEmail) {
      return res.status(400).json({
        success: false,
        message: "Name and email are required to send an invitation",
      });
    }

    const targetRole = String(role || "").trim().toLowerCase();
    if (!ADMIN_STAFF_ROLES.includes(targetRole)) {
      return res.status(400).json({
        success: false,
        message: `Role must be one of: ${ADMIN_STAFF_ROLES.join(", ")}`,
      });
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing && existing.accountStatus !== "invited") {
      return res.status(400).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const inviteTokenHash = hashToken(rawToken);
    const inviteExpiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
    const cleanPermissions =
      targetRole === "admin" ? null : sanitizePermissions(permissions);

    let staffUser;
    if (existing && existing.accountStatus === "invited") {
      existing.name = name.trim();
      existing.role = targetRole;
      existing.designation =
        designation?.trim() || `${ROLE_LABELS[targetRole] || "Staff"} Member`;
      existing.permissions = cleanPermissions;
      existing.invitedBy = req.user?.id || null;
      existing.invitedAt = new Date();
      existing.inviteTokenHash = inviteTokenHash;
      existing.inviteExpiresAt = inviteExpiresAt;
      staffUser = await existing.save();
    } else {
      staffUser = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        role: targetRole,
        accountStatus: "invited",
        designation:
          designation?.trim() || `${ROLE_LABELS[targetRole] || "Staff"} Member`,
        permissions: cleanPermissions,
        invitedBy: req.user?.id || null,
        invitedAt: new Date(),
        inviteTokenHash,
        inviteExpiresAt,
      });
    }

    const inviteUrl = buildInviteUrl(rawToken);
    let emailSent = false;
    try {
      await sendStaffInviteEmail({
        email: normalizedEmail,
        name: staffUser.name,
        role: targetRole,
        inviteUrl,
      });
      emailSent = true;
    } catch (mailErr) {
      console.warn("Staff invite email send failed:", mailErr.message);
    }

    const userObj = staffUser.toObject();
    delete userObj.password;
    delete userObj.inviteTokenHash;
    userObj.effectivePermissions = resolveEffectivePermissions(staffUser);

    await logAudit({
      req,
      action: "STAFF_INVITED",
      module: "users",
      targetType: "User",
      targetId: staffUser._id,
      targetLabel: staffUser.email,
      changes: {
        role: targetRole,
        designation: staffUser.designation,
        emailSent,
      },
    });

    return res.status(201).json({
      success: true,
      message: emailSent
        ? `Invitation sent to ${normalizedEmail}`
        : `Invitation created for ${normalizedEmail} (email delivery unavailable; share invite link manually)`,
      emailSent,
      inviteUrl,
      user: userObj,
    });
  } catch (error) {
    console.error("Invite Staff Member Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to invite team member",
    });
  }
};

const verifyStaffInvite = async (req, res) => {
  try {
    const { token } = req.params;
    if (!token) {
      return res.status(400).json({ success: false, message: "Invitation token is required" });
    }

    const user = await User.findOne({
      inviteTokenHash: hashToken(token),
      accountStatus: "invited",
      inviteExpiresAt: { $gt: new Date() },
    }).select("name email role designation invitedAt inviteExpiresAt");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Invitation is invalid or has expired",
      });
    }

    return res.status(200).json({
      success: true,
      invite: {
        name: user.name,
        email: user.email,
        role: user.role,
        roleLabel: ROLE_LABELS[user.role] || user.role,
        designation: user.designation,
        expiresAt: user.inviteExpiresAt,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to verify invitation",
    });
  }
};

const acceptStaffInvite = async (req, res) => {
  try {
    const { token } = req.params;
    const { password, name } = req.body || {};

    if (!password || String(password).length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters long",
      });
    }

    const user = await User.findOne({
      inviteTokenHash: hashToken(token),
      accountStatus: "invited",
      inviteExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Invitation is invalid or has expired",
      });
    }

    if (name?.trim()) {
      user.name = name.trim();
    }
    user.password = await bcrypt.hash(String(password), 10);
    user.accountStatus = "active";
    user.inviteTokenHash = null;
    user.inviteExpiresAt = null;
    await user.save();

    await logAudit({
      req,
      action: "ROLE_PERMISSIONS_UPDATED",
      module: "users",
      targetType: "User",
      targetId: user._id,
      targetLabel: user.email || user.name,
      changes: {
        before: beforeState,
        after: {
          role: user.role,
          designation: user.designation,
          permissions: user.permissions,
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: "Account activated! You can now sign in.",
    });
  } catch (error) {
    console.error("Accept Staff Invite Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to accept invitation",
    });
  }
};

const resendStaffInvite = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID" });
    }

    const user = await User.findById(userId);
    if (!user || user.accountStatus !== "invited") {
      return res.status(400).json({
        success: false,
        message: "Only pending invited accounts can be re-invited",
      });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    user.inviteTokenHash = hashToken(rawToken);
    user.inviteExpiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
    user.invitedAt = new Date();
    user.invitedBy = req.user?.id || user.invitedBy;
    await user.save();

    const inviteUrl = buildInviteUrl(rawToken);
    let emailSent = false;
    try {
      await sendStaffInviteEmail({
        email: user.email,
        name: user.name,
        role: user.role,
        inviteUrl,
      });
      emailSent = true;
    } catch (mailErr) {
      console.warn("Resend invite email failed:", mailErr.message);
    }

    return res.status(200).json({
      success: true,
      message: emailSent
        ? `Invitation resent to ${user.email}`
        : "New invitation link generated (email delivery unavailable)",
      emailSent,
      inviteUrl,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to resend invitation",
    });
  }
};

const updateStaffAccountStatus = async (req, res) => {
  try {
    const { userId } = req.params;
    const { status, reason } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID" });
    }

    if (!["active", "suspended"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be 'active' or 'suspended'",
      });
    }

    if (String(userId) === String(req.user?.id) && status === "suspended") {
      return res.status(400).json({
        success: false,
        message: "You cannot suspend your own account",
      });
    }

    const user = await User.findById(userId).select("-password -inviteTokenHash");
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (user.accountStatus === "invited" && status === "active") {
      return res.status(400).json({
        success: false,
        message: "Invited users must accept their invitation link to activate",
      });
    }

    user.accountStatus = status;
    const prevStatus = status === "suspended" ? "active" : "suspended";
    if (status === "suspended") {
      user.suspendedAt = new Date();
      user.suspendedReason = String(reason || "").trim();
      await AdminSession.updateMany(
        { user: user._id, isActive: true },
        {
          $set: {
            isActive: false,
            revokedAt: new Date(),
            revokedBy: req.user?.id || null,
            revokeReason: "Account suspended",
          },
        }
      );
    } else {
      user.suspendedAt = null;
      user.suspendedReason = "";
    }
    await user.save();

    await logAudit({
      req,
      action: status === "suspended" ? "STAFF_SUSPENDED" : "STAFF_REACTIVATED",
      module: "users",
      targetType: "User",
      targetId: user._id,
      targetLabel: user.email || user.name,
      changes: {
        before: { accountStatus: prevStatus },
        after: { accountStatus: status, reason: user.suspendedReason },
      },
    });

    await logAudit({
      req,
      action: "ROLE_PERMISSIONS_UPDATED",
      module: "users",
      targetType: "User",
      targetId: user._id,
      targetLabel: user.email || user.name,
      changes: {
        before: beforeState,
        after: {
          role: user.role,
          designation: user.designation,
          permissions: user.permissions,
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: `Account ${status === "suspended" ? "suspended" : "reactivated"} successfully`,
      user: {
        ...user.toObject(),
        effectivePermissions: resolveEffectivePermissions(user),
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to update account status",
    });
  }
};

const removeStaffAccess = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID" });
    }

    if (String(userId) === String(req.user?.id)) {
      return res.status(400).json({
        success: false,
        message: "You cannot remove your own admin access",
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (user.accountStatus === "invited") {
      await User.findByIdAndDelete(userId);
      await logAudit({
        req,
        action: "STAFF_INVITE_REVOKED",
        module: "users",
        targetType: "User",
        targetId: userId,
        targetLabel: user.email || user.name,
      });
      return res.status(200).json({
        success: true,
        deleted: true,
        message: "Pending invitation revoked and deleted",
      });
    }

    const prevRole = user.role;
    user.role = "user";
    user.permissions = null;
    user.designation = "";
    await user.save();

    await AdminSession.updateMany(
      { user: user._id, isActive: true },
      {
        $set: {
          isActive: false,
          revokedAt: new Date(),
          revokedBy: req.user?.id || null,
          revokeReason: "Staff access removed",
        },
      }
    );

    await logAudit({
      req,
      action: "STAFF_ACCESS_REMOVED",
      module: "users",
      targetType: "User",
      targetId: user._id,
      targetLabel: user.email || user.name,
      changes: { before: { role: prevRole }, after: { role: "user" } },
    });

    const userObj = user.toObject();
    delete userObj.password;
    delete userObj.inviteTokenHash;

    return res.status(200).json({
      success: true,
      deleted: false,
      message: "Staff access revoked; account demoted to Customer",
      user: {
        ...userObj,
        effectivePermissions: {},
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to remove staff access",
    });
  }
};

export {
  registerUser,
  loginUser,
  getAllUsers,
  getAdminProfile,
  updateAdminProfile,
  changeAdminPassword,
  getRoleConfig,
  createStaffUser,
  updateUserRoleAndPermissions,
  inviteStaffMember,
  verifyStaffInvite,
  acceptStaffInvite,
  resendStaffInvite,
  updateStaffAccountStatus,
  removeStaffAccess,
};
