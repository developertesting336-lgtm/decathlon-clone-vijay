import mongoose from "mongoose";

const giftCardTransactionSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["credit", "debit"],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
    },
    note: {
      type: String,
      trim: true,
      default: "",
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false },
);

const giftCardSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    pinHash: {
      type: String,
      required: true,
    },
    initialBalance: {
      type: Number,
      required: true,
      min: 100,
    },
    balance: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: "INR",
    },
    theme: {
      type: String,
      enum: ["classic", "birthday", "sports", "festive"],
      default: "classic",
    },
    purchasedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    recipientName: {
      type: String,
      trim: true,
      default: "",
    },
    recipientEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: "",
      index: true,
    },
    senderName: {
      type: String,
      trim: true,
      default: "",
    },
    personalMessage: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
    deliveryStatus: {
      type: String,
      enum: ["pending", "sent", "failed"],
      default: "pending",
    },
    sentAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ["active", "redeemed", "expired", "cancelled", "pending_payment"],
      default: "active",
      index: true,
    },
    paymentMethod: {
      type: String,
      enum: ["CARD", "UPI", "DEMO", "ADMIN"],
      default: "CARD",
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed"],
      default: "paid",
    },
    stripePaymentIntentId: {
      type: String,
      default: "",
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    transactions: [giftCardTransactionSchema],
  },
  {
    timestamps: true,
  },
);

giftCardSchema.index({ purchasedBy: 1, createdAt: -1 });
giftCardSchema.index({ recipientEmail: 1, createdAt: -1 });

const GiftCard = mongoose.model("GiftCard", giftCardSchema);

export default GiftCard;
