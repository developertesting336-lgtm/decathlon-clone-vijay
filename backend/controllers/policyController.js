import PolicyDocument, { POLICY_CATEGORIES } from "../models/PolicyDocument.js";
import { validatePolicyFileContent } from "../middleware/policyUploadMiddleware.js";
import {
  extractTextFromBuffer,
  normalizePolicyText,
  computeContentHash,
  chunkPolicyText,
} from "../services/rag/documentProcessorService.js";
import { generateDocumentEmbeddings } from "../services/rag/embeddingService.js";
import {
  isPineconeConfigured,
  upsertPolicyVectors,
  deletePolicyVectors,
} from "../services/rag/pineconeService.js";
import {
  answerPolicyQuestion,
  POLICY_NOT_FOUND_FALLBACK,
} from "../services/rag/policyRagService.js";

/**
 * Safely index (or replace) a PolicyDocument in Pinecone.
 * Guarantees old vectors are only deleted AFTER new vectors are successfully upserted.
 */
async function indexPolicyDocument(doc, { normalizedText, title, category, fileName, mimeType, fileSize, contentHash, userId }) {
  if (!isPineconeConfigured()) {
    throw new Error("Vector database (Pinecone) is not configured.");
  }

  const chunks = chunkPolicyText(normalizedText);
  if (chunks.length === 0) {
    throw new Error("Document contains no indexable text after normalization.");
  }

  const nextVersion = doc.lastIndexedAt ? (doc.version || 1) + 1 : doc.version || 1;
  const oldVectorIds = Array.isArray(doc.vectorIds) ? [...doc.vectorIds] : [];
  const newVectorIds = chunks.map((_, idx) => `${doc._id}_v${nextVersion}_${idx}`);
  let upsertedNewVectors = false;

  try {
    const embeddings = await generateDocumentEmbeddings(chunks, { title, category });

    const records = chunks.map((chunk, idx) => ({
      id: newVectorIds[idx],
      values: embeddings[idx],
      metadata: {
        documentId: String(doc._id),
        documentName: fileName,
        category,
        chunkIndex: idx,
        content: chunk,
      },
    }));

    await upsertPolicyVectors(records);
    upsertedNewVectors = true;

    // Remove old vectors only after new vectors are safely stored
    if (oldVectorIds.length > 0) {
      await deletePolicyVectors(oldVectorIds).catch((cleanupErr) => {
        console.warn("Failed to remove previous Pinecone vectors:", cleanupErr.message);
      });
    }

    doc.title = title;
    doc.category = category;
    doc.fileName = fileName;
    if (mimeType) doc.mimeType = mimeType;
    if (typeof fileSize === "number") doc.fileSize = fileSize;
    doc.contentHash = contentHash;
    doc.normalizedText = normalizedText;
    doc.chunkCount = chunks.length;
    doc.vectorIds = newVectorIds;
    doc.version = nextVersion;
    doc.status = "indexed";
    doc.lastIndexedAt = new Date();
    doc.errorMessage = "";
    if (userId) doc.uploadedBy = userId;

    await doc.save();
    return doc;
  } catch (err) {
    // Cleanup newly upserted vectors if failure happened after upsert
    if (upsertedNewVectors) {
      await deletePolicyVectors(newVectorIds).catch(() => {});
    }
    doc.status = "failed";
    doc.errorMessage = err.message || "Indexing failed";
    await doc.save().catch(() => {});
    throw err;
  }
}

/**
 * POST /api/policies/upload
 * Admin-only: Upload PDF, DOCX, or TXT policy document and index into Pinecone.
 */
export const uploadAndIngestPolicy = async (req, res) => {
  try {
    const { title, category, replaceExisting } = req.body;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ success: false, message: "Policy document file is required." });
    }

    if (!category || !POLICY_CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: `Invalid policy category. Supported categories: ${POLICY_CATEGORIES.join(", ")}`,
      });
    }

    const fileType = validatePolicyFileContent(file);
    const rawText = await extractTextFromBuffer(file.buffer, fileType);
    const normalizedText = normalizePolicyText(rawText);

    if (!normalizedText || normalizedText.length < 20) {
      return res.status(400).json({
        success: false,
        message: "Could not extract meaningful text from the uploaded document.",
      });
    }

    const docTitle = (title || file.originalname || "Untitled Policy").trim();
    const contentHash = computeContentHash(normalizedText);
    const shouldReplace = replaceExisting === true || replaceExisting === "true";

    // Check duplicate content within the same category
    const duplicate = await PolicyDocument.findOne({ category, contentHash });
    if (duplicate && !shouldReplace) {
      return res.status(409).json({
        success: false,
        message: `Duplicate policy document: "${duplicate.title}" with identical content already exists in "${category}".`,
      });
    }

    let doc = duplicate;
    if (!doc && shouldReplace) {
      doc = await PolicyDocument.findOne({ category, title: docTitle });
    }

    if (!doc) {
      doc = await PolicyDocument.create({
        title: docTitle,
        category,
        fileName: file.originalname,
        mimeType: file.mimetype,
        fileSize: file.size,
        contentHash,
        normalizedText,
        status: "pending",
        uploadedBy: req.user?.id || req.user?._id || null,
      });
    }

    await indexPolicyDocument(doc, {
      normalizedText,
      title: docTitle,
      category,
      fileName: file.originalname,
      mimeType: file.mimetype,
      fileSize: file.size,
      contentHash,
      userId: req.user?.id || req.user?._id || null,
    });

    return res.status(201).json({
      success: true,
      message: "Policy document uploaded and indexed successfully.",
      data: {
        _id: doc._id,
        title: doc.title,
        category: doc.category,
        fileName: doc.fileName,
        chunkCount: doc.chunkCount,
        version: doc.version,
        status: doc.status,
        lastIndexedAt: doc.lastIndexedAt,
      },
    });
  } catch (err) {
    console.error("uploadAndIngestPolicy error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to upload and index policy document.",
    });
  }
};

/**
 * POST /api/policies/ingest
 * Admin-only: Ingest raw policy text directly into Pinecone.
 */
export const ingestRawPolicy = async (req, res) => {
  try {
    const { title, category, content, fileName, replaceExisting } = req.body;

    if (!title?.trim() || !content?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Policy title and content are required.",
      });
    }

    if (!category || !POLICY_CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: `Invalid policy category. Supported categories: ${POLICY_CATEGORIES.join(", ")}`,
      });
    }

    const normalizedText = normalizePolicyText(content);
    if (normalizedText.length < 20) {
      return res.status(400).json({
        success: false,
        message: "Policy content is too short to index.",
      });
    }

    const docTitle = title.trim();
    const docFileName = (fileName || `${docTitle.toLowerCase().replace(/\s+/g, "-")}.txt`).trim();
    const contentHash = computeContentHash(normalizedText);
    const shouldReplace = Boolean(replaceExisting);

    const duplicate = await PolicyDocument.findOne({ category, contentHash });
    if (duplicate && !shouldReplace) {
      return res.status(409).json({
        success: false,
        message: `Duplicate policy content already exists under "${duplicate.title}" in "${category}".`,
      });
    }

    let doc = duplicate;
    if (!doc && shouldReplace) {
      doc = await PolicyDocument.findOne({ category, title: docTitle });
    }

    if (!doc) {
      doc = await PolicyDocument.create({
        title: docTitle,
        category,
        fileName: docFileName,
        mimeType: "text/plain",
        fileSize: Buffer.byteLength(normalizedText, "utf8"),
        contentHash,
        normalizedText,
        status: "pending",
        uploadedBy: req.user?.id || req.user?._id || null,
      });
    }

    await indexPolicyDocument(doc, {
      normalizedText,
      title: docTitle,
      category,
      fileName: docFileName,
      mimeType: "text/plain",
      fileSize: Buffer.byteLength(normalizedText, "utf8"),
      contentHash,
      userId: req.user?.id || req.user?._id || null,
    });

    return res.status(201).json({
      success: true,
      message: "Policy content ingested and indexed successfully.",
      data: {
        _id: doc._id,
        title: doc.title,
        category: doc.category,
        fileName: doc.fileName,
        chunkCount: doc.chunkCount,
        version: doc.version,
        status: doc.status,
        lastIndexedAt: doc.lastIndexedAt,
      },
    });
  } catch (err) {
    console.error("ingestRawPolicy error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to ingest policy document.",
    });
  }
};

/**
 * GET /api/policies
 * Admin-only: List indexed policy documents.
 */
export const listPolicies = async (req, res) => {
  try {
    const { category, status } = req.query;
    const filter = {};
    if (category && category !== "all") filter.category = category;
    if (status && status !== "all") filter.status = status;

    const docs = await PolicyDocument.find(filter)
      .select("-normalizedText -vectorIds")
      .sort({ updatedAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: docs.length,
      categories: POLICY_CATEGORIES,
      data: docs,
    });
  } catch (err) {
    console.error("listPolicies error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch policy documents.",
    });
  }
};

/**
 * DELETE /api/policies/:id
 * Admin-only: Delete a policy document and its vectors from Pinecone.
 */
export const deletePolicy = async (req, res) => {
  try {
    const doc = await PolicyDocument.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: "Policy document not found." });
    }

    if (Array.isArray(doc.vectorIds) && doc.vectorIds.length > 0) {
      await deletePolicyVectors(doc.vectorIds);
    }

    await PolicyDocument.findByIdAndDelete(doc._id);

    return res.status(200).json({
      success: true,
      message: "Policy document and its vector embeddings deleted successfully.",
    });
  } catch (err) {
    console.error("deletePolicy error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to delete policy document.",
    });
  }
};

/**
 * POST /api/policies/reindex
 * Admin-only: Re-index a specific policy document (:id in body) or all stored policy documents.
 */
export const reindexPolicies = async (req, res) => {
  try {
    const { id } = req.body || {};
    const filter = id ? { _id: id } : {};
    const docs = await PolicyDocument.find(filter);

    if (docs.length === 0) {
      return res.status(404).json({
        success: false,
        message: id ? "Policy document not found." : "No policy documents available to re-index.",
      });
    }

    const results = [];
    for (const doc of docs) {
      try {
        await indexPolicyDocument(doc, {
          normalizedText: doc.normalizedText,
          title: doc.title,
          category: doc.category,
          fileName: doc.fileName,
          mimeType: doc.mimeType,
          fileSize: doc.fileSize,
          contentHash: doc.contentHash,
          userId: req.user?.id || req.user?._id || null,
        });
        results.push({ id: doc._id, title: doc.title, status: "indexed", chunkCount: doc.chunkCount });
      } catch (err) {
        results.push({ id: doc._id, title: doc.title, status: "failed", error: err.message });
      }
    }

    const failedCount = results.filter((r) => r.status === "failed").length;
    return res.status(failedCount === results.length ? 500 : 200).json({
      success: failedCount < results.length,
      message: `Re-indexed ${results.length - failedCount} of ${results.length} policy document(s).`,
      results,
    });
  } catch (err) {
    console.error("reindexPolicies error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to re-index policy documents.",
    });
  }
};

/**
 * POST /api/policies/chat
 * Public (optionalAuth + rate-limited): Direct RAG policy Q&A endpoint.
 */
export const chatWithPolicies = async (req, res) => {
  try {
    const { message = "", history = [], category = null } = req.body || {};
    const userQuery = String(message).trim();

    if (!userQuery) {
      return res.status(400).json({
        success: false,
        message: "Message is required.",
      });
    }

    const ragResult = await answerPolicyQuestion(userQuery, history, { category });

    if (ragResult.unavailable) {
      return res.status(200).json({
        success: true,
        type: "policy_fallback",
        reply:
          "Our policy search service is temporarily unavailable. Please try again shortly or contact our customer support team for assistance.",
        sources: [],
        suggestions: ["Talk to Support", "Track My Order"],
      });
    }

    return res.status(200).json({
      success: true,
      type: ragResult.found ? "policy_rag" : "policy_fallback",
      reply: ragResult.reply || POLICY_NOT_FOUND_FALLBACK,
      sources: ragResult.sources || [],
      suggestions: ["Return policy", "Shipping policy", "Warranty policy", "Talk to Support"],
    });
  } catch (err) {
    console.error("chatWithPolicies error:", err);
    return res.status(500).json({
      success: false,
      message: "Unable to process policy question right now.",
      reply: POLICY_NOT_FOUND_FALLBACK,
      sources: [],
    });
  }
};
