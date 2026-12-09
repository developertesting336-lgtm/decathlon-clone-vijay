import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    price: {
      type: Number,
      required: true,
      min: 0,
    },

    discountPrice: {
      type: Number,
      default: 0,
      min: 0,
    },

    previousPrice: {
      type: Number,
      default: 0,
      min: 0,
    },

    lowestPriceIn30Days: {
      type: Number,
      default: 0,
      min: 0,
    },

    highestPriceIn30Days: {
      type: Number,
      default: 0,
      min: 0,
    },

    priceHistory: [
      {
        price: { type: Number, required: true },
        discountPrice: { type: Number, default: 0 },
        effectivePrice: { type: Number, required: true },
        effectiveDate: { type: Date, default: Date.now },
        reason: { type: String, default: "Price update", trim: true },
      },
    ],

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: false,
    },

    categories: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Category",
      },
    ],

    subcategory: {
      type: String,
      trim: true,
      default: "",
    },

    images: [
      {
        type: String,
      },
    ],

    view360: {
      enabled: { type: Boolean, default: false },
      frames: [{ type: String, trim: true }],
      defaultFrame: { type: Number, default: 0, min: 0 },
      autoRotate: { type: Boolean, default: false },
      spinSpeedMs: { type: Number, default: 80, min: 20, max: 500 },
    },

    stock: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },

    brand: {
      type: String,
      default: "Decathlon",
      trim: true,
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

    merchType: {
      type: String,
      enum: ["", "Jersey", "Training Kit", "Scarf", "Cap", "Hoodie", "Accessory"],
      default: "",
      trim: true,
    },

    kitType: {
      type: String,
      enum: ["", "Home", "Away", "Third", "Goalkeeper"],
      default: "",
      trim: true,
    },

    season: {
      type: String,
      trim: true,
      default: "",
    },

    customizationConfig: {
      isCustomizable: { type: Boolean, default: false },
      customizationFee: { type: Number, default: 0, min: 0 },
      maxNameLength: { type: Number, default: 12, min: 1, max: 20 },
      minNumber: { type: Number, default: 1, min: 0 },
      maxNumber: { type: Number, default: 99, min: 0, max: 999 },
      availablePatches: [
        {
          name: { type: String, trim: true, required: true },
          price: { type: Number, default: 0, min: 0 },
          image: { type: String, trim: true, default: "" },
        },
      ],
      previewConfig: {
        backImage: { type: String, trim: true, default: "" },
        textColor: { type: String, trim: true, default: "#FFFFFF" },
        fontStyle: { type: String, trim: true, default: "athletic" },
      },
    },

    gender: {
      type: String,
      enum: ["Men", "Women", "Kids", "Unisex"],
      default: "Unisex",
      trim: true,
    },

    size: [
      {
        type: String,
        trim: true,
      },
    ],

    color: [
      {
        type: String,
        trim: true,
      },
    ],

    variants: [
      {
        color: { type: String, trim: true, default: "" },
        size: { type: String, trim: true, default: "" },
        price: { type: Number, min: 0, default: 0 },
        stock: { type: Number, min: 0, default: 0 },
        sku: { type: String, trim: true, default: "" },
      },
    ],

    discountPercent: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    review: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },

    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },

    reviewCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    onSale: {
      type: Boolean,
      default: false,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    status: {
      type: String,
      enum: ["active", "draft", "scheduled", "archived"],
      default: "active",
      index: true,
    },

    publishAt: {
      type: Date,
      default: null,
      index: true,
    },

    unpublishAt: {
      type: Date,
      default: null,
      index: true,
    },

    lowStockNotified: {
      type: Boolean,
      default: false,
    },
  },

  {
    timestamps: true,
  },
);

productSchema.index({ category: 1 });
productSchema.index({ categories: 1 });
productSchema.index({ subcategory: 1 });
productSchema.index({ isActive: 1, category: 1 });
productSchema.index({ isActive: 1, subcategory: 1 });
productSchema.index({ isActive: 1, createdAt: -1 });
productSchema.index({ isActive: 1, price: 1 });
productSchema.index({ isActive: 1, league: 1, team: 1 });
productSchema.index({ isActive: 1, merchType: 1 });
productSchema.index({ isActive: 1, "customizationConfig.isCustomizable": 1 });

const Product = mongoose.model("Product", productSchema);

export default Product;
