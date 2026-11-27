import express from "express";

import {
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
  reorderCategory,
  bulkUpdateCategories,
} from "../controllers/categoryController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/adminMiddleware.js";
import {
  cacheResponse,
  invalidateCacheOnSuccess,
} from "../middleware/cacheMiddleware.js";
import upload from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.get("/", cacheResponse("categories", 900), getCategories);

router.get("/:id", cacheResponse("categories", 900), getCategoryById);

router.post(
  "/bulk",
  authMiddleware,
  requirePermission("categories", "edit"),
  invalidateCacheOnSuccess("categories", "products"),
  bulkUpdateCategories,
);

router.post(
  "/",
  authMiddleware,
  requirePermission("categories", "create"),
  invalidateCacheOnSuccess("categories", "products"),
  upload.single("image"),
  createCategory,
);

router.put(
  "/reorder",
  authMiddleware,
  requirePermission("categories", "reorder"),
  invalidateCacheOnSuccess("categories", "products"),
  reorderCategory,
);

router.put(
  "/:id",
  authMiddleware,
  requirePermission("categories", "edit"),
  invalidateCacheOnSuccess("categories", "products"),
  upload.single("image"),
  updateCategory,
);  

router.delete(
  "/:id",
  authMiddleware,
  requirePermission("categories", "delete"),
  invalidateCacheOnSuccess("categories", "products"),
  deleteCategory,
);

export default router;
