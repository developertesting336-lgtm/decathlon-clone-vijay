import express from "express";

import {
  createBanner,
  getBanners,
  getActiveBanner,
  updateBanner,
  deleteBanner,
} from "../controllers/bannerController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/adminMiddleware.js";
import {
  cacheResponse,
  invalidateCacheOnSuccess,
} from "../middleware/cacheMiddleware.js";
import upload from "../middleware/uploadMiddleware.js";


const router = express.Router();

router.get(
  "/active/:type",
  cacheResponse("banners", 600),
  getActiveBanner
);

router.get(
  "/",
  cacheResponse("banners", 600),
  getBanners
);

router.post(
  "/",
  authMiddleware,
  requirePermission("banners", "create"),
  invalidateCacheOnSuccess("banners"),
  upload.any(),
  createBanner
);

router.put(
  "/:id",
  authMiddleware,
  requirePermission("banners", "edit"),
  invalidateCacheOnSuccess("banners"),
  upload.any(),
  updateBanner
);

router.delete(
  "/:id",
  authMiddleware,
  requirePermission("banners", "delete"),
  invalidateCacheOnSuccess("banners"),
  deleteBanner
);

export default router;