import express from "express";

import {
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
} from "../controllers/adminController.js";
import {
  googleLogin,
  confirmGoogleLogin,
  getMe,
} from "../controllers/googleAuthController.js";
import {
  setupTwoFactor,
  enableTwoFactor,
  disableTwoFactor,
  regenerateBackupCodes,
  verifyTwoFactorLogin,
} from "../controllers/twoFactorController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware, { requirePermission } from "../middleware/adminMiddleware.js";
import upload from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.post("/register", registerUser);

router.post("/login", loginUser);

router.post("/2fa/verify-login", verifyTwoFactorLogin);

router.post("/2fa/setup", authMiddleware, adminMiddleware, setupTwoFactor);

router.post("/2fa/enable", authMiddleware, adminMiddleware, enableTwoFactor);

router.post("/2fa/disable", authMiddleware, adminMiddleware, disableTwoFactor);

router.post(
  "/2fa/backup-codes/regenerate",
  authMiddleware,
  adminMiddleware,
  regenerateBackupCodes
);

router.post("/google", googleLogin);

router.post("/google/confirm", confirmGoogleLogin);


router.get("/me", authMiddleware, getMe);

router.get("/profile", authMiddleware, adminMiddleware, getAdminProfile);

router.put(
  "/profile",
  authMiddleware,
  adminMiddleware,
  upload.single("avatar"),
  updateAdminProfile,
);

router.put(
  "/change-password",
  authMiddleware,
  adminMiddleware,
  changeAdminPassword,
);

router.get(
  "/admin/users",
  authMiddleware,
  requirePermission("users", "view"),
  getAllUsers
);

router.get(
  "/admin/roles",
  authMiddleware,
  adminMiddleware,
  getRoleConfig
);

router.post(
  "/admin/staff",
  authMiddleware,
  requirePermission("users", "manageRoles"),
  createStaffUser
);

router.put(
  "/admin/users/:userId/role",
  authMiddleware,
  requirePermission("users", "manageRoles"),
  updateUserRoleAndPermissions
);

router.post(
  "/admin/staff/invite",
  authMiddleware,
  requirePermission("users", "manageRoles"),
  inviteStaffMember
);

router.get("/admin/staff/invite/:token", verifyStaffInvite);

router.post("/admin/staff/accept-invite/:token", acceptStaffInvite);

router.post(
  "/admin/users/:userId/resend-invite",
  authMiddleware,
  requirePermission("users", "manageRoles"),
  resendStaffInvite
);

router.patch(
  "/admin/users/:userId/status",
  authMiddleware,
  requirePermission("users", "manageRoles"),
  updateStaffAccountStatus
);

router.delete(
  "/admin/users/:userId/staff",
  authMiddleware,
  requirePermission("users", "manageRoles"),
  removeStaffAccess
);

export default router;