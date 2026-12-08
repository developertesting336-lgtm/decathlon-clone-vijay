import mongoose from "mongoose";

const referralSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      unique: true,
      default: "default",
    },
    isEnabled: {
      type: Boolean,
      default: true,
    },
    referrerRewardAmount: {
      type: Number,
      default: 200,
      min: 0,
    },
    refereeRewardAmount: {
      type: Number,
      default: 100,
      min: 0,
    },
    minQualifyingOrderAmount: {
      type: Number,
      default: 999,
      min: 0,
    },
    maxRewardsPerReferrer: {
      type: Number,
      default: 25,
      min: 1,
    },
    rewardTriggerStatus: {
      type: String,
      enum: ["confirmed", "delivered"],
      default: "delivered",
    },
  },
  {
    timestamps: true,
  },
);

referralSettingsSchema.statics.getSettings = async function () {
  let doc = await this.findOne({ key: "default" });
  if (!doc) {
    doc = await this.create({ key: "default" });
  }
  return doc;
};

const ReferralSettings = mongoose.model(
  "ReferralSettings",
  referralSettingsSchema,
);

export default ReferralSettings;
