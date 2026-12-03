import express from "express";
import {
  getProductQuestions,
  createProductQuestion,
  answerProductQuestion,
  toggleQuestionHelpful,
  toggleAnswerHelpful,
  getAllQuestionsAdmin,
  moderateProductQuestion,
  deleteProductQuestion,
} from "../controllers/productQuestionController.js";
import authMiddleware from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/adminMiddleware.js";

const router = express.Router();

/* ADMIN - LIST ALL QUESTIONS */
router.get(
  "/admin/all",
  authMiddleware,
  requirePermission("reviews", "view"),
  getAllQuestionsAdmin,
);

/* PUBLIC - GET QUESTIONS FOR PRODUCT */
router.get("/product/:productId", getProductQuestions);

/* USER - ASK QUESTION */
router.post("/product/:productId", authMiddleware, createProductQuestion);

/* USER / STAFF - ANSWER QUESTION */
router.post("/:questionId/answer", authMiddleware, answerProductQuestion);

/* USER - HELPFUL VOTE ON QUESTION */
router.post("/:questionId/helpful", authMiddleware, toggleQuestionHelpful);

/* USER - HELPFUL VOTE ON ANSWER */
router.post(
  "/:questionId/answers/:answerId/helpful",
  authMiddleware,
  toggleAnswerHelpful,
);

/* ADMIN - MODERATE QUESTION */
router.patch(
  "/:questionId/moderate",
  authMiddleware,
  requirePermission("reviews", "moderate"),
  moderateProductQuestion,
);

/* OWNER / ADMIN - DELETE QUESTION */
router.delete("/:questionId", authMiddleware, deleteProductQuestion);

export default router;
