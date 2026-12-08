import mongoose from "mongoose";

const kitBundleItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    roleLabel: {
      type: String,
      trim: true,
      default: "",
      maxlength: 60,
    },
    isRequired: {
      type: Boolean,
      default: true,
    },
    defaultQuantity: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  { _id: false },
);

const kitBundleSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Bundle title is required"],
      trim: true,
      maxlength: [120, "Bundle title cannot exceed 120 characters"],
    },
    slug: {
      type: String,
      required: [true, "Bundle slug is required"],
      unique: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: [600, "Description cannot exceed 600 characters"],
    },
    sport: {
      type: String,
      trim: true,
      default: "",
    },
    league: {
      type: String,
      trim: true,
      default: "",
    },
    team: {
      type: String,
      trim: true,
      default: "",
    },
    bannerImage: {
      type: String,
      trim: true,
      default: "",
    },
    anchorProducts: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
      },
    ],
    items: {
      type: [kitBundleItemSchema],
      validate: {
        validator: function (arr) {
          return Array.isArray(arr) && arr.length >= 2;
        },
        message: "A kit bundle must contain at least 2 products",
      },
    },
    discountType: {
      type: String,
      enum: {
        values: ["percentage", "flat"],
        message: "discountType must be either 'percentage' or 'flat'",
      },
      required: true,
      default: "percentage",
    },
    discountValue: {
      type: Number,
      required: true,
      min: [0, "Discount value cannot be negative"],
      validate: {
        validator: function (val) {
          if (val < 0) return false;
          if (this.discountType === "percentage" && val > 80) return false;
          return true;
        },
        message: "Percentage discount cannot exceed 80%",
      },
    },
    minItemsForDiscount: {
      type: Number,
      default: 2,
      min: 2,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    validFrom: {
      type: Date,
      default: null,
    },
    validUntil: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

kitBundleSchema.pre("validate", function () {
  if (!this.slug && this.title) {
    this.slug = String(this.title)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }
});

kitBundleSchema.index({ isActive: 1, anchorProducts: 1 });
kitBundleSchema.index({ isActive: 1, "items.product": 1 });
kitBundleSchema.index({ isActive: 1, sport: 1, league: 1, team: 1 });

const KitBundle = mongoose.model("KitBundle", kitBundleSchema);

export default KitBundle;
