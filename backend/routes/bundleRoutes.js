import express from "express";
import {
  getBundles,
  getBundlesForProduct,
  createBundle,
  updateBundle,
  deleteBundle,
} from "../controllers/bundleController.js";
import authMiddleware from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/adminMiddleware.js";

const router = express.Router();

router.get("/for-product/:productId", getBundlesForProduct);
router.get("/", getBundles);

router.post(
  "/",
  authMiddleware,
  requirePermission("products", "create"),
  createBundle,
);

router.put(
  "/:id",
  authMiddleware,
  requirePermission("products", "edit"),
  updateBundle,
);

router.delete(
  "/:id",
  authMiddleware,
  requirePermission("products", "delete"),
  deleteBundle,
);

export default router;
