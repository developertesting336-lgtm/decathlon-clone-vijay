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
} from "../controllers/giftCardController.js";
import authMiddleware from "../middleware/authMiddleware.js";
import adminMiddleware from "../middleware/adminMiddleware.js";

const router = express.Router();

/* PUBLIC - CHECK GIFT CARD BALANCE */
router.post("/check-balance", checkGiftCardBalance);

/* USER - PURCHASE, CONFIRM, SEND, LIST */
router.post("/purchase", authMiddleware, purchaseGiftCard);
router.get("/my-cards", authMiddleware, getMyGiftCards);
router.post("/:id/confirm-payment", authMiddleware, confirmGiftCardPayment);
router.post("/:id/send", authMiddleware, sendOrResendGiftCard);

/* ADMIN - CREATE, LIST, MANAGE */
router.get("/admin/all", authMiddleware, adminMiddleware, getAllGiftCardsAdmin);
router.post("/admin/create", authMiddleware, adminMiddleware, adminCreateGiftCard);
router.patch(
  "/admin/:id/status",
  authMiddleware,
  adminMiddleware,
  adminUpdateGiftCardStatus,
);

export default router;
