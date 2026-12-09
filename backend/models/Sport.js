import mongoose from "mongoose";

export const slugifySport = (value = "") =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const sportSchema = new mongoose.Schema(
  {
    name: {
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
        return slugifySport(this.name || "");
      },
    },
    tagline: {
      type: String,
      trim: true,
      default: "",
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    heroImage: {
      type: String,
      trim: true,
      default: "",
    },
    bannerImage: {
      type: String,
      trim: true,
      default: "",
    },
    accentColor: {
      type: String,
      trim: true,
      default: "#3643ba",
    },
    featuredCategories: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Category",
      },
    ],
    featuredBundles: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "KitBundle",
      },
    ],
    skillLevels: [
      {
        label: { type: String, trim: true, required: true },
        description: { type: String, trim: true, default: "" },
        filterTag: { type: String, trim: true, default: "" },
      },
    ],
    buyingGuides: [
      {
        title: { type: String, trim: true, required: true },
        summary: { type: String, trim: true, default: "" },
        tips: [{ type: String, trim: true }],
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    displayOrder: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

sportSchema.pre("validate", function () {
  if (!this.slug && this.name) {
    this.slug = slugifySport(this.name);
  } else if (this.slug) {
    this.slug = slugifySport(this.slug);
  }
});

const Sport = mongoose.model("Sport", sportSchema);

export default Sport;
