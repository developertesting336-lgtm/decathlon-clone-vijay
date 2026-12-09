import express from "express";

import {
  createProduct,
  getProducts,
  getFanGearFacets,
  getProductById,
  getPriceHistory,
  updateProduct,
  deleteProduct,
  bulkUpdateProducts,
  getRelatedProducts,
} from "../controllers/productController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/adminMiddleware.js";
import {
  cacheResponse,
  invalidateCacheOnSuccess,
} from "../middleware/cacheMiddleware.js";
import upload from "../middleware/uploadMiddleware.js";

const router = express.Router();

const ALLOWED_PRODUCT_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);
const ALLOWED_PRODUCT_IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

const uploadProductImages = (req, res, next) => {
  upload.fields([
    { name: "images", maxCount: 5 },
    { name: "frames360", maxCount: 36 },
  ])(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message || "Invalid image upload",
      });
    }
    const imageFiles = Array.isArray(req.files?.images) ? req.files.images : [];
    const frameFiles = Array.isArray(req.files?.frames360) ? req.files.frames360 : [];
    const files = [...imageFiles, ...frameFiles];
    for (const file of files) {
      const mime = (file.mimetype || "").toLowerCase();
      const name = file.originalname || "";
      if (!ALLOWED_PRODUCT_IMAGE_MIMES.has(mime) && !ALLOWED_PRODUCT_IMAGE_EXT.test(name)) {
        return res.status(400).json({
          success: false,
          message: `Unsupported image "${name}". Only JPG, PNG, and WEBP images are allowed.`,
        });
      }
      if (/\.svg$/i.test(name) || mime === "image/svg+xml" || /\.gif$/i.test(name) || mime === "image/gif") {
        return res.status(400).json({
          success: false,
          message: `SVG and GIF files are not allowed ("${name}"). Please upload JPG, PNG, or WEBP.`,
        });
      }
    }
    next();
  });
};

router.get("/fan-gear/facets", cacheResponse("products", 300), getFanGearFacets);
router.get("/:productId/related", cacheResponse("products", 300), getRelatedProducts);
router.get("/:id/price-history", getPriceHistory);

router.post(
  "/bulk",
  authMiddleware,
  requirePermission("products", "bulk"),
  invalidateCacheOnSuccess("products", "categories"),
  bulkUpdateProducts,
);

router.post(
  "/",
  authMiddleware,
  requirePermission("products", "create"),
  invalidateCacheOnSuccess("products", "categories"),
  uploadProductImages,
  createProduct,
);

router.get("/", cacheResponse("products", 300, { varyByAdmin: true }), getProducts);

router.get("/:id", cacheResponse("products", 300, { varyByAdmin: true }), getProductById);

router.put(
  "/:id",
  authMiddleware,
  requirePermission("products", "edit"),
  invalidateCacheOnSuccess("products", "categories"),
  uploadProductImages,
  updateProduct,
);

router.delete(
  "/:id",
  authMiddleware,
  requirePermission("products", "delete"),
  invalidateCacheOnSuccess("products", "categories"),
  deleteProduct,
);

export default router;
