import mongoose from "mongoose";

export const slugifyChallenge = (value = "") =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const METRIC_LABELS = {
  distance_km: "km",
  workouts: "workouts",
  minutes: "min",
  steps: "steps",
};

const challengeSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      index: true,
      default: function () {
        return slugifyChallenge(this.title || "");
      },
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    sport: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    bannerImage: {
      type: String,
      trim: true,
      default: "",
    },
    metricType: {
      type: String,
      enum: ["distance_km", "workouts", "minutes", "steps"],
      default: "distance_km",
    },
    targetValue: {
      type: Number,
      required: true,
      min: 1,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    rewardPoints: {
      type: Number,
      default: 100,
      min: 0,
    },
    badgeName: {
      type: String,
      trim: true,
      default: "",
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

challengeSchema.pre("validate", function () {
  if (!this.slug && this.title) {
    this.slug = slugifyChallenge(this.title);
  } else if (this.slug) {
    this.slug = slugifyChallenge(this.slug);
  }
});

challengeSchema.methods.computeStatus = function (now = new Date()) {
  const start = new Date(this.startDate);
  const end = new Date(this.endDate);
  if (now < start) return "upcoming";
  if (now > end) return "completed";
  return "active";
};

const Challenge = mongoose.model("Challenge", challengeSchema);

export default Challenge;
