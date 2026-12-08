import express from "express";
import { addToCart, addBundleToCart, getCart, updateCartQuantity, removeFromCart, clearCart, syncCart} from "../controllers/cartController.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/sync", authMiddleware, syncCart);

router.post("/bundle", authMiddleware, addBundleToCart);

router.post("/", authMiddleware, addToCart);

router.get("/", authMiddleware, getCart);

router.put("/:productId", authMiddleware, updateCartQuantity);

router.delete("/:productId", authMiddleware, removeFromCart);

router.delete("/",authMiddleware,clearCart);

export default router;