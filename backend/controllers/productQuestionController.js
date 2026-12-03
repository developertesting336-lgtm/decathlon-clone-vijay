import mongoose from "mongoose";
import ProductQuestion from "../models/ProductQuestion.js";
import Product from "../models/Product.js";
import { checkVerifiedPurchase } from "./reviewController.js";
import { isStaffRole, ROLE_LABELS, hasPermission } from "../config/permissions.js";
import { isRequestAdmin } from "../middleware/authMiddleware.js";

const APPROVED_FILTER = {
  $or: [{ moderationStatus: "approved" }, { moderationStatus: { $exists: false } }],
};

const POPULATE_CONFIG = [
  { path: "user", select: "name role" },
  { path: "answers.user", select: "name role" },
];

const populateQuestion = (query) => query.populate(POPULATE_CONFIG);

/**
 * GET /api/product-questions/product/:productId
 * Public endpoint returning approved Q&A for a product with search, filter, and stats.
 */
export const getProductQuestions = async (req, res) => {
  try {
    const { productId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(400).json({ message: "Invalid product ID" });
    }

    const {
      search = "",
      filter = "all",
      sort = "recent",
      page = 1,
      limit = 10,
    } = req.query;

    const prodObjId = new mongoose.Types.ObjectId(productId);
    const baseMatch = { product: prodObjId, ...APPROVED_FILTER };

    const allApproved = await populateQuestion(
      ProductQuestion.find(baseMatch).sort({ createdAt: -1 }),
    ).lean();

    const totalQuestions = allApproved.length;
    const answeredCount = allApproved.filter(
      (q) => Array.isArray(q.answers) && q.answers.length > 0,
    ).length;
    const staffAnsweredCount = allApproved.filter(
      (q) => Array.isArray(q.answers) && q.answers.some((a) => a.isStaff),
    ).length;

    let filtered = allApproved;

    const trimmedSearch = String(search || "").trim().toLowerCase();
    if (trimmedSearch) {
      filtered = filtered.filter((q) => {
        const inQuestion = String(q.question || "")
          .toLowerCase()
          .includes(trimmedSearch);
        const inAnswers = (q.answers || []).some((a) =>
          String(a.answer || "")
            .toLowerCase()
            .includes(trimmedSearch),
        );
        return inQuestion || inAnswers;
      });
    }

    if (filter === "answered") {
      filtered = filtered.filter((q) => (q.answers || []).length > 0);
    } else if (filter === "unanswered") {
      filtered = filtered.filter((q) => (q.answers || []).length === 0);
    } else if (filter === "staff") {
      filtered = filtered.filter((q) =>
        (q.answers || []).some((a) => a.isStaff),
      );
    }

    if (sort === "helpful") {
      filtered = [...filtered].sort(
        (a, b) => (b.helpfulVotes?.length || 0) - (a.helpfulVotes?.length || 0),
      );
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
    const totalFiltered = filtered.length;
    const startIdx = (pageNum - 1) * limitNum;
    const paginated = filtered.slice(startIdx, startIdx + limitNum);

    return res.status(200).json({
      questions: paginated,
      stats: {
        totalQuestions,
        answeredCount,
        unansweredCount: Math.max(0, totalQuestions - answeredCount),
        staffAnsweredCount,
      },
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: totalFiltered,
        totalPages: Math.max(1, Math.ceil(totalFiltered / limitNum)),
      },
    });
  } catch (error) {
    console.error("Get Product Questions Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * POST /api/product-questions/product/:productId
 * Authenticated user asks a question on a product.
 */
export const createProductQuestion = async (req, res) => {
  try {
    const { productId } = req.params;
    const userId = req.user?.id || req.user?._id;
    const questionText = String(req.body?.question || "").trim();

    if (!mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(400).json({ message: "Invalid product ID" });
    }
    if (questionText.length < 5) {
      return res.status(400).json({
        message: "Question must be at least 5 characters long",
      });
    }
    if (questionText.length > 500) {
      return res.status(400).json({
        message: "Question must be 500 characters or fewer",
      });
    }

    const productExists = await Product.exists({ _id: productId });
    if (!productExists) {
      return res.status(404).json({ message: "Product not found" });
    }

    const { isVerifiedPurchase } = await checkVerifiedPurchase(userId, productId);

    const created = await ProductQuestion.create({
      product: productId,
      user: userId,
      question: questionText,
      isVerifiedBuyer: isVerifiedPurchase,
      moderationStatus: "approved",
    });

    const populated = await populateQuestion(
      ProductQuestion.findById(created._id),
    ).lean();

    return res.status(201).json({
      message: "Question posted successfully",
      question: populated,
    });
  } catch (error) {
    console.error("Create Product Question Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * POST /api/product-questions/:questionId/answer
 * Authenticated customer (verified buyer or regular user) or staff member posts an answer.
 */
export const answerProductQuestion = async (req, res) => {
  try {
    const { questionId } = req.params;
    const userId = req.user?.id || req.user?._id;
    const answerText = String(req.body?.answer || "").trim();

    if (!mongoose.Types.ObjectId.isValid(questionId)) {
      return res.status(400).json({ message: "Invalid question ID" });
    }
    if (answerText.length < 2) {
      return res.status(400).json({
        message: "Answer must be at least 2 characters long",
      });
    }
    if (answerText.length > 1000) {
      return res.status(400).json({
        message: "Answer must be 1000 characters or fewer",
      });
    }

    const questionDoc = await ProductQuestion.findById(questionId);
    if (!questionDoc) {
      return res.status(404).json({ message: "Question not found" });
    }

    const staff = isStaffRole(req.user?.role) || isRequestAdmin(req);
    let isVerifiedBuyer = false;
    if (!staff) {
      const check = await checkVerifiedPurchase(userId, questionDoc.product);
      isVerifiedBuyer = check.isVerifiedPurchase;
    }

    questionDoc.answers.push({
      user: userId,
      answer: answerText,
      isStaff: staff,
      staffRole: staff ? ROLE_LABELS[req.user?.role] || "Staff" : "",
      isVerifiedBuyer,
    });

    await questionDoc.save();

    const populated = await populateQuestion(
      ProductQuestion.findById(questionDoc._id),
    ).lean();

    return res.status(201).json({
      message: staff ? "Staff answer posted" : "Answer posted successfully",
      question: populated,
    });
  } catch (error) {
    console.error("Answer Product Question Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * POST /api/product-questions/:questionId/helpful
 * Toggle helpful vote on a question.
 */
export const toggleQuestionHelpful = async (req, res) => {
  try {
    const { questionId } = req.params;
    const userId = String(req.user?.id || req.user?._id || "");

    if (!mongoose.Types.ObjectId.isValid(questionId)) {
      return res.status(400).json({ message: "Invalid question ID" });
    }

    const questionDoc = await ProductQuestion.findById(questionId);
    if (!questionDoc) {
      return res.status(404).json({ message: "Question not found" });
    }

    const existingIndex = questionDoc.helpfulVotes.findIndex(
      (id) => String(id) === userId,
    );

    let hasVoted = false;
    if (existingIndex >= 0) {
      questionDoc.helpfulVotes.splice(existingIndex, 1);
    } else {
      questionDoc.helpfulVotes.push(userId);
      hasVoted = true;
    }

    await questionDoc.save();

    return res.status(200).json({
      helpfulCount: questionDoc.helpfulVotes.length,
      hasVoted,
    });
  } catch (error) {
    console.error("Toggle Question Helpful Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * POST /api/product-questions/:questionId/answers/:answerId/helpful
 * Toggle helpful vote on an answer.
 */
export const toggleAnswerHelpful = async (req, res) => {
  try {
    const { questionId, answerId } = req.params;
    const userId = String(req.user?.id || req.user?._id || "");

    if (
      !mongoose.Types.ObjectId.isValid(questionId) ||
      !mongoose.Types.ObjectId.isValid(answerId)
    ) {
      return res.status(400).json({ message: "Invalid question or answer ID" });
    }

    const questionDoc = await ProductQuestion.findById(questionId);
    if (!questionDoc) {
      return res.status(404).json({ message: "Question not found" });
    }

    const answerDoc = questionDoc.answers.id(answerId);
    if (!answerDoc) {
      return res.status(404).json({ message: "Answer not found" });
    }

    const existingIndex = answerDoc.helpfulVotes.findIndex(
      (id) => String(id) === userId,
    );

    let hasVoted = false;
    if (existingIndex >= 0) {
      answerDoc.helpfulVotes.splice(existingIndex, 1);
    } else {
      answerDoc.helpfulVotes.push(userId);
      hasVoted = true;
    }

    await questionDoc.save();

    return res.status(200).json({
      helpfulCount: answerDoc.helpfulVotes.length,
      hasVoted,
    });
  } catch (error) {
    console.error("Toggle Answer Helpful Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * GET /api/product-questions/admin/all
 * Admin endpoint to list and filter all product questions.
 */
export const getAllQuestionsAdmin = async (req, res) => {
  try {
    const { status = "all", answered = "all", search = "" } = req.query;

    const all = await ProductQuestion.find({})
      .populate("user", "name email role")
      .populate("answers.user", "name role")
      .populate("product", "name images")
      .sort({ createdAt: -1 })
      .lean();

    const stats = {
      total: all.length,
      unanswered: all.filter((q) => (q.answers || []).length === 0).length,
      approved: all.filter(
        (q) => !q.moderationStatus || q.moderationStatus === "approved",
      ).length,
      hidden: all.filter((q) => q.moderationStatus === "hidden").length,
    };

    let filtered = all;

    if (status !== "all") {
      filtered = filtered.filter(
        (q) => (q.moderationStatus || "approved") === status,
      );
    }

    if (answered === "unanswered") {
      filtered = filtered.filter((q) => (q.answers || []).length === 0);
    } else if (answered === "answered") {
      filtered = filtered.filter((q) => (q.answers || []).length > 0);
    }

    const qSearch = String(search || "").trim().toLowerCase();
    if (qSearch) {
      filtered = filtered.filter((q) => {
        const inQ = String(q.question || "").toLowerCase().includes(qSearch);
        const inProd = String(q.product?.name || "")
          .toLowerCase()
          .includes(qSearch);
        const inUser = String(q.user?.name || "")
          .toLowerCase()
          .includes(qSearch);
        return inQ || inProd || inUser;
      });
    }

    return res.status(200).json({
      questions: filtered,
      stats,
    });
  } catch (error) {
    console.error("Admin Get Questions Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * PATCH /api/product-questions/:questionId/moderate
 * Admin moderation endpoint (approved / hidden).
 */
export const moderateProductQuestion = async (req, res) => {
  try {
    const { questionId } = req.params;
    const { moderationStatus } = req.body;

    if (!mongoose.Types.ObjectId.isValid(questionId)) {
      return res.status(400).json({ message: "Invalid question ID" });
    }
    if (!["approved", "hidden"].includes(moderationStatus)) {
      return res.status(400).json({
        message: "moderationStatus must be 'approved' or 'hidden'",
      });
    }

    const updated = await populateQuestion(
      ProductQuestion.findByIdAndUpdate(
        questionId,
        { moderationStatus },
        { new: true },
      ),
    ).lean();

    if (!updated) {
      return res.status(404).json({ message: "Question not found" });
    }

    return res.status(200).json({
      message: `Question ${moderationStatus}`,
      question: updated,
    });
  } catch (error) {
    console.error("Moderate Question Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/**
 * DELETE /api/product-questions/:questionId
 * Question owner or authorized admin/staff can delete a question.
 */
export const deleteProductQuestion = async (req, res) => {
  try {
    const { questionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(questionId)) {
      return res.status(400).json({ message: "Invalid question ID" });
    }

    const questionDoc = await ProductQuestion.findById(questionId);
    if (!questionDoc) {
      return res.status(404).json({ message: "Question not found" });
    }

    const userId = String(req.user?.id || req.user?._id || "");
    const isOwner = String(questionDoc.user) === userId;
    const canAdminDelete =
      isRequestAdmin(req) && hasPermission(req.user, "reviews", "delete");

    if (!isOwner && !canAdminDelete) {
      return res.status(403).json({
        message: "Not authorized to delete this question",
      });
    }

    await questionDoc.deleteOne();
    return res.status(200).json({ message: "Question deleted" });
  } catch (error) {
    console.error("Delete Question Error:", error);
    return res.status(500).json({ message: error.message });
  }
};
