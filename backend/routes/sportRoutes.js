import express from "express";
import {
  getSports,
  getSportBySlug,
  getSportProducts,
  getAdminSports,
  createSport,
  updateSport,
  deleteSport,
} from "../controllers/sportController.js";
import authMiddleware from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/adminMiddleware.js";
import {
  cacheResponse,
  invalidateCacheOnSuccess,
} from "../middleware/cacheMiddleware.js";
import upload from "../middleware/uploadMiddleware.js";

const router = express.Router();

const uploadSportImages = (req, res, next) => {
  upload.fields([
    { name: "heroImage", maxCount: 1 },
    { name: "bannerImage", maxCount: 1 },
  ])(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message || "Invalid image upload",
      });
    }
    next();
  });
};

router.get("/admin/all", authMiddleware, requirePermission("categories", "view"), getAdminSports);

router.get("/", cacheResponse("sports", 300), getSports);
router.get("/:slug/products", cacheResponse("sports", 300), getSportProducts);
router.get("/:slug", cacheResponse("sports", 300), getSportBySlug);

router.post(
  "/",
  authMiddleware,
  requirePermission("categories", "create"),
  invalidateCacheOnSuccess("sports"),
  uploadSportImages,
  createSport
);

router.put(
  "/:id",
  authMiddleware,
  requirePermission("categories", "edit"),
  invalidateCacheOnSuccess("sports"),
  uploadSportImages,
  updateSport
);

router.delete(
  "/:id",
  authMiddleware,
  requirePermission("categories", "delete"),
  invalidateCacheOnSuccess("sports"),
  deleteSport
);

export default router;
