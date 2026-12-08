import mongoose from "mongoose";

const referralSchema = new mongoose.Schema(
  {
    referrer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    referee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    referralCodeUsed: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["pending", "qualified", "rewarded", "cancelled"],
      default: "pending",
      index: true,
    },
    qualifyingOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
    },
    referrerReward: {
      type: Number,
      default: 0,
      min: 0,
    },
    refereeReward: {
      type: Number,
      default: 0,
      min: 0,
    },
    rewardedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

referralSchema.index({ referrer: 1, status: 1, createdAt: -1 });

const Referral = mongoose.model("Referral", referralSchema);

export default Referral;
