import express from "express";
import {
  purchaseGiftCard,
  confirmGiftCardPayment,
  sendOrResendGiftCard,
  getMyGiftCards,
  checkGiftCardBalance,
  getAllGiftCardsAdmin,
  adminCreateGiftCard,
  adminUpdateGiftCardStatus,
  validateGiftCardRedemption,
  getGiftCardTransactions,
  adminAdjustGiftCardBalance,
  adminUpdateGiftCardExpiry,
} from "../controllers/giftCardController.js";
import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";

const router = express.Router();

/* PUBLIC - CHECK GIFT CARD BALANCE */
router.post("/check-balance", checkGiftCardBalance);

/* USER - PURCHASE, CONFIRM, SEND, VALIDATE, LIST */
router.post("/purchase", authMiddleware, purchaseGiftCard);
router.post("/validate-redemption", authMiddleware, validateGiftCardRedemption);
router.get("/my-cards", authMiddleware, getMyGiftCards);
router.get("/:id/transactions", authMiddleware, getGiftCardTransactions);
router.post("/:id/confirm-payment", authMiddleware, confirmGiftCardPayment);
router.post("/:id/send", authMiddleware, sendOrResendGiftCard);

/* ADMIN - CREATE, LIST, MANAGE */
router.get("/admin/all", authMiddleware, adminMiddleware, getAllGiftCardsAdmin);
router.post("/admin/create", authMiddleware, adminMiddleware, adminCreateGiftCard);
router.post(
  "/admin/:id/adjust-balance",
  authMiddleware,
  adminMiddleware,
  adminAdjustGiftCardBalance,
);
router.patch(
  "/admin/:id/expiry",
  authMiddleware,
  adminMiddleware,
  adminUpdateGiftCardExpiry,
);
router.patch(
  "/admin/:id/status",
  authMiddleware,
  adminMiddleware,
  adminUpdateGiftCardStatus,
);

export default router;
