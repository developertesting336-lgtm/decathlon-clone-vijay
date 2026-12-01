import mongoose from "mongoose";

export const POLICY_CATEGORIES = [
  "Return and Refund Policy",
  "Exchange Policy",
  "Shipping and Delivery Policy",
  "Order Cancellation Policy",
  "Warranty Policy",
  "Payment Policy",
  "Privacy Policy",
  "Terms and Conditions",
];

/**
 * Policy Document Schema
 * Tracks uploaded Decathlon policy files, normalized text, Pinecone vector IDs,
 * and ingestion status for safe updates, duplicate prevention, and re-indexing.
 */
const policyDocumentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      enum: POLICY_CATEGORIES,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    mimeType: {
      type: String,
      default: "text/plain",
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    contentHash: {
      type: String,
      required: true,
    },
    normalizedText: {
      type: String,
      required: true,
    },
    chunkCount: {
      type: Number,
      default: 0,
    },
    vectorIds: [
      {
        type: String,
      },
    ],
    status: {
      type: String,
      enum: ["pending", "indexed", "failed"],
      default: "pending",
    },
    version: {
      type: Number,
      default: 1,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    lastIndexedAt: {
      type: Date,
      default: null,
    },
    errorMessage: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate policy content within the same category
policyDocumentSchema.index({ category: 1, contentHash: 1 }, { unique: true });
policyDocumentSchema.index({ category: 1, status: 1 });

const PolicyDocument = mongoose.model("PolicyDocument", policyDocumentSchema);

export default PolicyDocument;
