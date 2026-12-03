import mongoose from "mongoose";

const answerSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    answer: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    isStaff: {
      type: Boolean,
      default: false,
    },
    staffRole: {
      type: String,
      trim: true,
      default: "",
    },
    isVerifiedBuyer: {
      type: Boolean,
      default: false,
    },
    helpfulVotes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
  },
  {
    timestamps: true,
  },
);

const productQuestionSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    question: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    isVerifiedBuyer: {
      type: Boolean,
      default: false,
    },
    helpfulVotes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    moderationStatus: {
      type: String,
      enum: ["approved", "hidden", "pending"],
      default: "approved",
      index: true,
    },
    answers: [answerSchema],
  },
  {
    timestamps: true,
  },
);

productQuestionSchema.index({ product: 1, moderationStatus: 1, createdAt: -1 });

const ProductQuestion = mongoose.model("ProductQuestion", productQuestionSchema);

export default ProductQuestion;
