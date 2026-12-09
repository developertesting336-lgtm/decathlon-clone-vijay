import mongoose from "mongoose";

const activityLogSchema = new mongoose.Schema(
  {
    value: {
      type: Number,
      required: true,
      min: 0.1,
    },
    note: {
      type: String,
      trim: true,
      default: "",
      maxlength: 200,
    },
    source: {
      type: String,
      enum: ["manual", "verified"],
      default: "manual",
    },
    loggedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const challengeParticipationSchema = new mongoose.Schema(
  {
    challengeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Challenge",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    progressValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    logs: [activityLogSchema],
    completed: {
      type: Boolean,
      default: false,
      index: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    rewardClaimed: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

challengeParticipationSchema.index(
  { challengeId: 1, userId: 1 },
  { unique: true }
);

const ChallengeParticipation = mongoose.model(
  "ChallengeParticipation",
  challengeParticipationSchema
);

export default ChallengeParticipation;
