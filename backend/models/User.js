import mongoose from "mongoose";
import { ALL_USER_ROLES, ADMIN_STAFF_ROLES } from "../config/permissions.js";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
    },

    googleId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },

    phone: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },

    password: {
      type: String,
      required: function () {
        return ADMIN_STAFF_ROLES.includes(this.role) && this.accountStatus !== "invited";
      },
    },

    role: {
      type: String,
      enum: ALL_USER_ROLES,
      default: "user",
    },

    accountStatus: {
      type: String,
      enum: ["active", "invited", "suspended"],
      default: "active",
    },

    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    invitedAt: {
      type: Date,
      default: null,
    },

    inviteTokenHash: {
      type: String,
      default: null,
    },

    inviteExpiresAt: {
      type: Date,
      default: null,
    },

    suspendedAt: {
      type: Date,
      default: null,
    },

    suspendedReason: {
      type: String,
      default: "",
    },

    twoFactorEnabled: {
      type: Boolean,
      default: false,
    },

    twoFactorSecret: {
      type: String,
      default: null,
    },

    twoFactorPendingSecret: {
      type: String,
      default: null,
    },

    twoFactorBackupCodes: {
      type: [String],
      default: [],
    },

    twoFactorEnabledAt: {
      type: Date,
      default: null,
    },

    permissions: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    avatar: {
      type: String,
      default: "",
    },

    designation: {
      type: String,
      default: "Store Administrator",
    },

    dob: {
      type: String,
      default: "",
    },

    gender: {
      type: String,
      default: "",
    },

    cardNumber: {
      type: String,
      default: "2 094724 479967",
    },

    walletBalance: {
      type: Number,
      default: 0,
      min: 0,
    },

    loyaltyPoints: {
      type: Number,
      default: 0,
      min: 0,
    },

    lifetimeLoyaltyPoints: {
      type: Number,
      default: 0,
      min: 0,
    },

    loyaltyTier: {
      type: String,
      enum: ["Bronze", "Silver", "Gold", "Platinum"],
      default: "Bronze",
    },

    referralCode: {
      type: String,
      unique: true,
      sparse: true,
      uppercase: true,
      trim: true,
      index: true,
    },

    referredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    isPhoneVerified: {
      type: Boolean,
      default: true,
    },

    lastLoginAt: {
      type: Date,
      default: null,
    },

    previousLoginAt: {
      type: Date,
      default: null,
    },

    communicationPreferences: {
      abandonedCartAndRecommendations: {
        type: Boolean,
        default: true,
      },
      feedbackAndSurveys: {
        type: Boolean,
        default: false,
      },
      expertTipsAndOffers: {
        type: Boolean,
        default: true,
      },
      membershipUpdates: {
        type: Boolean,
        default: true,
      },
      emailChannel: {
        type: Boolean,
        default: true,
      },
      language: {
        type: String,
        default: "English (India)",
      },
    },
  },
  {
    timestamps: true,
  },
);

userSchema.methods.recordLogin = async function () {
  const now = new Date();
  if (this.lastLoginAt) {
    const hoursSinceLast =
      (now.getTime() - new Date(this.lastLoginAt).getTime()) / (1000 * 60 * 60);
    if (hoursSinceLast >= 20 || !this.previousLoginAt) {
      this.previousLoginAt = this.lastLoginAt;
    }
  }
  this.lastLoginAt = now;
  return await this.save();
};

export const calculateLoyaltyTier = (lifetimePoints = 0) => {
  const pts = Number(lifetimePoints || 0);
  if (pts >= 5000) return "Platinum";
  if (pts >= 2000) return "Gold";
  if (pts >= 500) return "Silver";
  return "Bronze";
};

userSchema.methods.recalculateLoyaltyTier = function () {
  this.loyaltyTier = calculateLoyaltyTier(
    Math.max(Number(this.lifetimeLoyaltyPoints || 0), Number(this.loyaltyPoints || 0)),
  );
  return this.loyaltyTier;
};

export const calculateUserInactivityDays = (user) => {
  if (!user || !user.lastLoginAt) return -1;
  const now = Date.now();
  const lastLoginDiff =
    (now - new Date(user.lastLoginAt).getTime()) / (1000 * 60 * 60 * 24);
  const prevLoginDiff = user.previousLoginAt
    ? (now - new Date(user.previousLoginAt).getTime()) / (1000 * 60 * 60 * 24)
    : -1;
  return Math.max(lastLoginDiff, prevLoginDiff);
};

const User = mongoose.model(
  "User",
  userSchema,
);

export default User;