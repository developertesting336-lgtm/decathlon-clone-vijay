import mongoose from "mongoose";
import Product from "../models/Product.js";
import Category from "../models/Category.js";
import Offer from "../models/Offer.js";
import { calculateBestOfferForProduct, syncOfferStatuses } from "./offerController.js";
import { emitHomepageUpdate, emitProductUpdate } from "../socket/socketManager.js";
import { checkAndNotifyLowStock } from "../services/notificationService.js";
import { sendAdminNotification } from "../services/notificationService.js";
import { notifyRestockedSubscribers } from "../services/restockNotificationService.js";
import { checkAndNotifyPriceDrop } from "../services/priceDropService.js";

import { getMultipleImageUrls } from "../utils/uploadToCloudinary.js";
import { clearCategoriesCache } from "./categoryController.js";
import { isRequestAdmin } from "../middleware/authMiddleware.js";
import { invalidateNamespaces } from "../utils/cache.js";

/**
 * Automatically publishes scheduled products whose `publishAt` has arrived
 * and unpublishes active products whose `unpublishAt` has passed.
 */
export const syncScheduledProducts = async () => {
  const now = new Date();

  const publishFilter = {
    status: "scheduled",
    publishAt: { $ne: null, $lte: now },
    $or: [{ unpublishAt: null }, { unpublishAt: { $gt: now } }],
  };

  const dueToPublish = await Product.find(publishFilter)
    .select("_id name")
    .lean();

  const [publishRes, unpublishRes] = await Promise.all([
    dueToPublish.length > 0
      ? Product.updateMany(publishFilter, {
          $set: { status: "active", isActive: true },
        })
      : Promise.resolve({ modifiedCount: 0 }),
    Product.updateMany(
      {
        status: "active",
        unpublishAt: { $ne: null, $lte: now },
      },
      { $set: { status: "draft", isActive: false } }
    ),
  ]);

  if ((publishRes.modifiedCount || 0) > 0 && dueToPublish.length > 0) {
    await Promise.all(
      dueToPublish.map((prod) =>
        sendAdminNotification({
          title: "Scheduled Product Launched",
          body: `"${prod.name}" has been automatically published and is now live in the store.`,
          type: "PRODUCT_LAUNCH",
          url: "/products",
        }).catch(() => {})
      )
    );
  }

  if ((publishRes.modifiedCount || 0) > 0 || (unpublishRes.modifiedCount || 0) > 0) {
    await invalidateNamespaces("products", "categories").catch(() => {});
    emitHomepageUpdate("products_schedule_synced", {
      published: publishRes.modifiedCount || 0,
      unpublished: unpublishRes.modifiedCount || 0,
    });
  }

  return {
    published: publishRes.modifiedCount || 0,
    unpublished: unpublishRes.modifiedCount || 0,
  };
};

/*
========================================
HELPER
NORMALIZE ARRAY DATA
========================================
*/

const normalizeArray = (value) => {
  if (value === undefined || value === null) {
    return [];
  }

  /*
  ALREADY ARRAY
  */

  if (Array.isArray(value)) {
    return [
      ...new Set(value.map((item) => String(item).trim()).filter(Boolean)),
    ];
  }

  /*
  STRING
  */

  if (typeof value === "string") {
    const trimmedValue = value.trim();

    if (!trimmedValue) {
      return [];
    }

    /*
    JSON ARRAY
    */

    try {
      const parsedValue = JSON.parse(trimmedValue);

      if (Array.isArray(parsedValue)) {
        return [
          ...new Set(
            parsedValue.map((item) => String(item).trim()).filter(Boolean),
          ),
        ];
      }
    } catch (error) {
      // Not JSON
    }

    /*
    COMMA SEPARATED
    */

    return [
      ...new Set(
        trimmedValue
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    ];
  }

  return [];
};

const toScalar = (value, defaultValue = undefined) => {
  if (value === undefined || value === null) {
    return defaultValue;
  }
  if (Array.isArray(value)) {
    return value.length > 0 ? value[0] : defaultValue;
  }
  return value;
};

/*
========================================
SEARCH HELPERS
========================================
*/

const escapeRegex = (str) => {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

// Common sports / ecommerce synonyms and associations
const SEARCH_SYNONYMS = {
  bag: ["backpack", "rucksack", "duffle", "duffel", "tote", "pouch", "bag"],
  bags: ["backpack", "backpacks", "rucksack", "rucksacks", "duffle", "duffel", "tote", "bag"],
  backpack: ["bag", "bags", "rucksack", "backpack"],
  backpacks: ["bag", "bags", "rucksack", "rucksacks", "backpack"],
  shoe: ["footwear", "sneaker", "boot", "sandal", "shoe"],
  shoes: ["footwear", "sneakers", "boots", "sandals", "shoes"],
  cycle: ["bike", "bicycle", "cycling", "cycle"],
  cycles: ["bikes", "bicycles", "cycling", "cycles"],
  jacket: ["coat", "windcheater", "fleece", "raincoat", "jacket"],
  jackets: ["coats", "windcheaters", "fleece", "raincoats", "jackets"],
  tshirt: ["t-shirt", "tee", "top", "jersey"],
  "t-shirt": ["tshirt", "tee", "top", "jersey"],
  "t-shirts": ["tshirts", "tees", "tops", "jerseys"],
  tshirts: ["t-shirts", "tees", "tops", "jerseys"],
};

const getWordVariations = (word) => {
  const clean = String(word).toLowerCase().trim();
  if (!clean) return [];

  const variants = new Set([clean]);

  // Handle plural / singular
  if (clean.endsWith("ies") && clean.length > 4) {
    variants.add(clean.slice(0, -3) + "y");
  } else if (clean.endsWith("es") && clean.length > 3) {
    variants.add(clean.slice(0, -2));
    variants.add(clean.slice(0, -1));
  } else if (clean.endsWith("s") && clean.length > 3) {
    variants.add(clean.slice(0, -1));
  } else if (!clean.endsWith("s") && clean.length >= 2) {
    variants.add(clean + "s");
  }

  // Add synonyms if any
  if (SEARCH_SYNONYMS[clean]) {
    SEARCH_SYNONYMS[clean].forEach((s) => variants.add(s));
  }

  return Array.from(variants);
};

const calculateRelevance = (product, cleanQuery, tokens, matchedCategoryIds) => {
  let score = 0;
  const lowerQuery = cleanQuery.toLowerCase();
  const prodName = (product.name || "").toLowerCase().trim();
  const prodDesc = (product.description || "").toLowerCase();
  const prodBrand = (product.brand || "").toLowerCase();
  const prodGender = (product.gender || "").toLowerCase();
  const prodColors = Array.isArray(product.color)
    ? product.color.map((c) => String(c).toLowerCase())
    : [String(product.color || "").toLowerCase()];

  // 1. Exact name match (Highest: 100)
  if (prodName === lowerQuery) {
    score += 100;
  }
  // 2. Name starts with query (80)
  else if (prodName.startsWith(lowerQuery)) {
    score += 80;
  }
  // 3. Name contains full query (60)
  else if (prodName.includes(lowerQuery)) {
    score += 60;
  }

  // 4. Brand match (50)
  if (prodBrand === lowerQuery || prodBrand.startsWith(lowerQuery)) {
    score += 50;
  } else if (prodBrand.includes(lowerQuery)) {
    score += 40;
  }

  // 4b. Subcategory match (55)
  const prodSubcat = String(product.subcategory || "").toLowerCase();
  if (prodSubcat) {
    if (prodSubcat === lowerQuery || prodSubcat.startsWith(lowerQuery)) {
      score += 70;
    } else if (prodSubcat.includes(lowerQuery)) {
      score += 55;
    } else if (tokens.some((t) => prodSubcat.includes(t.toLowerCase()))) {
      score += 30;
    }
  }

  // 5. Category match (40)
  const catIdStr = product.category?._id?.toString() || product.category?.toString();
  const catIdsStrList = Array.isArray(product.categories)
    ? product.categories.map((c) => (c?._id ? c._id.toString() : c.toString()))
    : [];
  const matchesCat = matchedCategoryIds.some(
    (id) => id.toString() === catIdStr || catIdsStrList.includes(id.toString())
  );
  if (matchesCat) {
    score += 40;
  }

  // 6. Name contains tokens (up to 30)
  if (tokens.length > 0) {
    let tokenMatchesInName = 0;
    tokens.forEach((t) => {
      const tLower = t.toLowerCase();
      const tSingular =
        tLower.endsWith("s") && tLower.length > 3 ? tLower.slice(0, -1) : tLower;
      if (prodName.includes(tLower) || prodName.includes(tSingular)) {
        tokenMatchesInName++;
      }
    });
    score += Math.round((tokenMatchesInName / tokens.length) * 30);
  }

  // 7. Description contains query or tokens (20)
  if (prodDesc.includes(lowerQuery)) {
    score += 20;
  } else if (tokens.some((t) => prodDesc.includes(t.toLowerCase()))) {
    score += 10;
  }

  // 8. Color or Gender match (15)
  if (
    prodColors.some(
      (c) =>
        c.includes(lowerQuery) || tokens.some((t) => c.includes(t.toLowerCase()))
    )
  ) {
    score += 15;
  }
  if (prodGender === lowerQuery) {
    score += 15;
  }

  return score;
};

/*
========================================
CREATE PRODUCT
========================================
*/

const normalizeVariants = (raw, fallbackPrice = 0) => {
  if (!raw) return [];
  let parsed = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map((v) => ({
      color: String(v?.color || "").trim(),
      size: String(v?.size || "").trim(),
      price: Math.max(0, Number(v?.price ?? fallbackPrice) || 0),
      stock: Math.max(0, Math.floor(Number(v?.stock ?? 0) || 0)),
      sku: String(v?.sku || "").trim(),
    }))
    .filter((v) => v.color || v.size);
};

const extractUploadedFiles = (files, fieldName) => {
  if (!files) return [];
  if (Array.isArray(files)) {
    return fieldName === "images" ? files : [];
  }
  return Array.isArray(files[fieldName]) ? files[fieldName] : [];
};

const parseJsonArrayField = (rawValue, fallback = []) => {
  if (rawValue === undefined) return fallback;
  if (Array.isArray(rawValue)) return rawValue.filter(Boolean);
  if (typeof rawValue === "string") {
    const trimmed = rawValue.trim();
    if (!trimmed) return [];
    const parsed = JSON.parse(trimmed);
    return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
  }
  return fallback;
};

const buildView360Payload = (rawView360, baseFrames = [], uploadedFrames = [], currentView360 = {}) => {
  let parsed = rawView360;
  if (typeof rawView360 === "string") {
    try {
      parsed = rawView360.trim() ? JSON.parse(rawView360) : {};
    } catch {
      parsed = {};
    }
  }
  if (typeof parsed !== "object" || parsed === null) {
    parsed = {};
  }

  const frames = [...baseFrames, ...uploadedFrames].map((f) => String(f || "").trim()).filter(Boolean);
  const maxFrameIdx = Math.max(0, frames.length - 1);
  const rawDefaultFrame = Number(parsed.defaultFrame ?? currentView360.defaultFrame ?? 0);
  const defaultFrame = Number.isFinite(rawDefaultFrame)
    ? Math.min(maxFrameIdx, Math.max(0, Math.floor(rawDefaultFrame)))
    : 0;
  const rawSpinSpeed = Number(parsed.spinSpeedMs ?? currentView360.spinSpeedMs ?? 80);
  const spinSpeedMs = Number.isFinite(rawSpinSpeed)
    ? Math.min(500, Math.max(20, Math.floor(rawSpinSpeed)))
    : 80;
  const autoRotate =
    parsed.autoRotate !== undefined
      ? parsed.autoRotate === true || parsed.autoRotate === "true"
      : Boolean(currentView360.autoRotate);

  const requestedEnabled =
    parsed.enabled !== undefined
      ? parsed.enabled === true || parsed.enabled === "true"
      : frames.length >= 6
        ? currentView360.enabled !== false
        : false;

  return {
    enabled: frames.length >= 6 && requestedEnabled,
    frames,
    defaultFrame,
    autoRotate,
    spinSpeedMs,
  };
};

const normalizeCustomizationConfig = (rawConfig) => {
  if (!rawConfig) return undefined;
  let parsed = rawConfig;
  if (typeof rawConfig === "string") {
    try {
      parsed = JSON.parse(rawConfig);
    } catch {
      return undefined;
    }
  }
  if (typeof parsed !== "object" || parsed === null) return undefined;

  const patches = Array.isArray(parsed.availablePatches)
    ? parsed.availablePatches
        .filter((p) => p && String(p.name || "").trim())
        .map((p) => ({
          name: String(p.name).trim(),
          price: Math.max(0, Number(p.price || 0)),
          image: String(p.image || "").trim(),
        }))
    : [];

  return {
    isCustomizable: parsed.isCustomizable === true || parsed.isCustomizable === "true",
    customizationFee: Math.max(0, Number(parsed.customizationFee || 0)),
    maxNameLength: Math.min(20, Math.max(1, Number(parsed.maxNameLength || 12))),
    minNumber: Math.max(0, Number(parsed.minNumber ?? 1)),
    maxNumber: Math.min(999, Math.max(0, Number(parsed.maxNumber ?? 99))),
    availablePatches: patches,
    previewConfig: {
      backImage: String(parsed.previewConfig?.backImage || "").trim(),
      textColor: String(parsed.previewConfig?.textColor || "#FFFFFF").trim(),
      fontStyle: String(parsed.previewConfig?.fontStyle || "athletic").trim(),
    },
  };
};

const buildMultiRegexFilter = (rawParam) => {
  if (!rawParam) return null;
  const parts = String(rawParam)
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  if (parts.length === 1) {
    return { $regex: `^${escapeRegex(parts[0])}$`, $options: "i" };
  }
  return {
    $in: parts.map((p) => new RegExp(`^${escapeRegex(p)}$`, "i")),
  };
};

const createProduct = async (req, res) => {
  try {
    const {
      name,
      description,
      price,
      discountPrice,
      discountPercent,
      onSale,
      category,
      categories,
      subcategory,
      stock,
      brand,
      gender,
      sport,
      league,
      team,
      merchType,
      kitType,
      season,
      customizationConfig,
      view360,
      size,
      color,
      variants,
      status,
      isActive,
      publishAt,
      unpublishAt,
    } = req.body;

    /*
    CATEGORIES
    */
    const categoryList = normalizeArray(categories || category);

    const pName = toScalar(name);
    const pDescription = toScalar(description);
    const pPrice = toScalar(price);
    const pDiscountPrice = toScalar(discountPrice, 0);
    const pDiscountPercent = toScalar(discountPercent, 0);
    const pOnSale = toScalar(onSale);
    const isOnSale = pOnSale === true || pOnSale === "true";
    const pSubcategory = toScalar(subcategory, "");
    const pStock = toScalar(stock, 0);
    const pBrand = toScalar(brand, "Decathlon");
    const pGender = toScalar(gender, "Unisex");

    const parseOptionalDate = (val) => {
      const scalar = toScalar(val);
      if (!scalar || String(scalar).trim() === "" || scalar === "null") return null;
      const d = new Date(scalar);
      return Number.isNaN(d.getTime()) ? null : d;
    };

    const pPublishAt = parseOptionalDate(publishAt);
    const pUnpublishAt = parseOptionalDate(unpublishAt);

    if (pPublishAt && pUnpublishAt && pUnpublishAt <= pPublishAt) {
      return res.status(400).json({
        message: "Unpublish date must be after the scheduled publish date",
      });
    }

    const rawStatus = String(toScalar(status, "active")).trim().toLowerCase();
    let pStatus = ["active", "draft", "scheduled", "archived"].includes(rawStatus)
      ? rawStatus
      : "active";

    if (pStatus === "scheduled") {
      if (!pPublishAt) {
        return res.status(400).json({
          message: "Scheduled launch date & time is required when status is Scheduled",
        });
      }
      if (pPublishAt <= new Date()) {
        pStatus = "active";
      }
    }

    const pIsActive =
      pStatus === "active"
        ? isActive !== undefined
          ? toScalar(isActive) === true || toScalar(isActive) === "true"
          : true
        : false;

    /*
    VALIDATION
    */

    if (!pName || !pDescription || pPrice === undefined || categoryList.length === 0) {
      return res.status(400).json({
        message:
          "Name, description, price and at least one category are required",
      });
    }

    /*
    IMAGES & 360° FRAMES
    */

    const imageFiles = extractUploadedFiles(req.files, "images");
    const frame360Files = extractUploadedFiles(req.files, "frames360");
    const images = await getMultipleImageUrls(imageFiles, "products");
    const uploadedFrames360 =
      frame360Files.length > 0
        ? await getMultipleImageUrls(frame360Files, "products/360")
        : [];
    const view360Payload = buildView360Payload(view360, [], uploadedFrames360);

    const productVariants = normalizeVariants(
      variants,
      Number(pDiscountPrice || 0) > 0 ? Number(pDiscountPrice) : Number(pPrice)
    );

    const productSize =
      normalizeArray(size).length > 0
        ? normalizeArray(size)
        : [...new Set(productVariants.map((v) => v.size).filter(Boolean))];

    const productColor =
      normalizeArray(color).length > 0
        ? normalizeArray(color)
        : [...new Set(productVariants.map((v) => v.color).filter(Boolean))];

    const computedStock =
      productVariants.length > 0
        ? productVariants.reduce((sum, v) => sum + v.stock, 0)
        : Number(pStock || 0);

    /*
    CREATE PRODUCT
    */

    const product = await Product.create({
      name: String(pName).trim(),
      description: String(pDescription).trim(),
      price: Number(pPrice),
      discountPrice: Number(pDiscountPrice || 0),
      discountPercent: Number(pDiscountPercent || 0),
      review: 0,
      averageRating: 0,
      reviewCount: 0,
      onSale: isOnSale,
      category: categoryList[0],
      categories: categoryList,
      subcategory: String(pSubcategory || "").trim(),
      images,
      stock: computedStock,
      brand: String(pBrand || "Decathlon").trim(),
      gender: String(pGender || "Unisex").trim(),
      sport: String(toScalar(sport, "")).trim(),
      league: String(toScalar(league, "")).trim(),
      team: String(toScalar(team, "")).trim(),
      merchType: String(toScalar(merchType, "")).trim(),
      kitType: String(toScalar(kitType, "")).trim(),
      season: String(toScalar(season, "")).trim(),
      ...(normalizeCustomizationConfig(customizationConfig)
        ? { customizationConfig: normalizeCustomizationConfig(customizationConfig) }
        : {}),
      view360: view360Payload,
      size: productSize,
      color: productColor,
      variants: productVariants,
      status: pStatus,
      isActive: pIsActive,
      publishAt: pPublishAt,
      unpublishAt: pUnpublishAt,
    });

    /*
    REALTIME UPDATE
    */

    emitProductUpdate("product_created", product);

    emitHomepageUpdate("product_created", {
      productId: product._id,
      categoryId: product.category,
      categories: product.categories,
      product,
    });

    /*
    RESPONSE
    */

    clearCategoriesCache();

    return res.status(201).json({
      message: "Product created successfully",

      product,
    });
  } catch (error) {
    console.error("Create Product Error:", error);

    return res.status(500).json({
      message: error.message,
    });
  }
};

/*
========================================
GET PRODUCTS
========================================
*/

const getProducts = async (req, res) => {
  try {
    const {
      search,
      category,
      subcategory,
      minPrice,
      maxPrice,
      brand,
      size,
      color,
      sport,
      league,
      team,
      merchType,
      kitType,
      season,
      customizableOnly,
      sort,
      page = 1,
      limit = 12,
      admin,
    } = req.query;

    /*
    FILTER
    */

    const filter = {};

    /*
    ACTIVE PRODUCTS
    */

    const isAdmin = admin === "true" && isRequestAdmin(req);
    try {
      await syncScheduledProducts();
    } catch (syncErr) {
      console.warn("Product schedule sync warning:", syncErr.message);
    }
    if (!isAdmin) {
      filter.isActive = true;
    }

    /*
    SEARCH & QUERY INTERPRETATION
    */

    let matchedCategoryIds = [];
    let matchedCategoryDocs = [];
    const isSearching = Boolean(search && String(search).trim());
    let cleanSearch = "";
    let searchTokens = [];
    let detectedGender = null;
    let detectedColor = null;
    let detectedBrand = null;
    let remainingQuery = "";

    if (isSearching) {
      // 1. Normalize input (trim, normalize quotes and apostrophes)
      cleanSearch = String(search)
        .trim()
        .replace(/[’‘`]/g, "'");
      let normalizedQuery = cleanSearch.toLowerCase();

      // 2. Gender Detection & Extraction (mandatory hard filter)
      const WOMEN_REGEX = /\b(women's|womens|women|woman|female|ladies)\b/i;
      const MEN_REGEX = /\b(men's|mens|men|man|male)\b/i;
      const KIDS_REGEX = /\b(kid's|kids|kid|children's|children|junior|boy's|boys|girl's|girls)\b/i;
      const UNISEX_REGEX = /\b(unisex)\b/i;

      // Check Women before Men to avoid substring confusion
      if (WOMEN_REGEX.test(normalizedQuery)) {
        detectedGender = "Women";
        normalizedQuery = normalizedQuery.replace(WOMEN_REGEX, " ").replace(/\s+/g, " ").trim();
      } else if (MEN_REGEX.test(normalizedQuery)) {
        detectedGender = "Men";
        normalizedQuery = normalizedQuery.replace(MEN_REGEX, " ").replace(/\s+/g, " ").trim();
      } else if (KIDS_REGEX.test(normalizedQuery)) {
        detectedGender = "Kids";
        normalizedQuery = normalizedQuery.replace(KIDS_REGEX, " ").replace(/\s+/g, " ").trim();
      } else if (UNISEX_REGEX.test(normalizedQuery)) {
        detectedGender = "Unisex";
        normalizedQuery = normalizedQuery.replace(UNISEX_REGEX, " ").replace(/\s+/g, " ").trim();
      }

      if (detectedGender) {
        filter.gender = detectedGender;
      }

      // 3. Color Detection & Extraction
      const KNOWN_COLORS = [
        "black", "white", "blue", "red", "green", "grey", "gray",
        "orange", "yellow", "pink", "purple", "khaki", "brown", "navy", "beige"
      ];

      for (const col of KNOWN_COLORS) {
        const colRegex = new RegExp(`\\b${col}\\b`, "i");
        if (colRegex.test(normalizedQuery)) {
          detectedColor = col.charAt(0).toUpperCase() + col.slice(1);
          const withoutColor = normalizedQuery.replace(colRegex, " ").replace(/\s+/g, " ").trim();
          if (withoutColor.length > 0 || detectedGender) {
            normalizedQuery = withoutColor;
            filter.color = { $regex: `^${col}$`, $options: "i" };
          }
          break;
        }
      }

      // 4. Brand Detection & Extraction
      const KNOWN_BRANDS = [
        "nike", "adidas", "puma", "reebok", "asics", "under armour",
        "decathlon", "quechua", "domyos", "kiprun", "kipsta", "inesis",
        "caperlan", "tribord", "corength", "rockrider", "kalenji", "btwin",
        "nabaiji", "forclaz", "fouganza", "tarmak", "kuikma", "artengo", "simond"
      ];

      for (const br of KNOWN_BRANDS) {
        const brRegex = new RegExp(`\\b${escapeRegex(br)}\\b`, "i");
        if (brRegex.test(normalizedQuery)) {
          detectedBrand = br.charAt(0).toUpperCase() + br.slice(1);
          const withoutBrand = normalizedQuery.replace(brRegex, " ").replace(/\s+/g, " ").trim();
          if (withoutBrand.length > 0 || detectedGender || detectedColor) {
            normalizedQuery = withoutBrand;
            filter.brand = { $regex: escapeRegex(br), $options: "i" };
          } else {
            filter.brand = { $regex: escapeRegex(br), $options: "i" };
          }
          break;
        }
      }

      remainingQuery = normalizedQuery.trim();

      // 5. Search on remaining query
      if (remainingQuery.length > 0) {
        searchTokens = remainingQuery
          .split(/\s+/)
          .map((t) => t.trim())
          .filter(Boolean);

        const allSearchVariants = new Set();
        getWordVariations(remainingQuery).forEach((v) => allSearchVariants.add(v));
        searchTokens.forEach((tok) => {
          getWordVariations(tok).forEach((v) => allSearchVariants.add(v));
        });

        const variantList = Array.from(allSearchVariants);

        // Dynamic Category Lookup on remaining query & variants
        const categoryConditions = [];
        variantList.forEach((variant) => {
          const esc = escapeRegex(variant);
          if (variant.length <= 4) {
            categoryConditions.push({ name: { $regex: `\\b${esc}(s)?\\b`, $options: "i" } });
            categoryConditions.push({ subcategory: { $regex: `\\b${esc}(s)?\\b`, $options: "i" } });
          } else {
            categoryConditions.push({ name: { $regex: esc, $options: "i" } });
            categoryConditions.push({ subcategory: { $regex: esc, $options: "i" } });
          }
        });

        if (categoryConditions.length > 0) {
          matchedCategoryDocs = await Category.find({
            $or: categoryConditions,
            isActive: true,
          }).select("_id name image");

          // Exclude categories of conflicting gender
          if (detectedGender === "Men") {
            matchedCategoryDocs = matchedCategoryDocs.filter(
              (c) => !/\bwomen\b/i.test(c.name)
            );
          } else if (detectedGender === "Women") {
            matchedCategoryDocs = matchedCategoryDocs.filter(
              (c) => !/\bmen\b/i.test(c.name) || /\bwomen\b/i.test(c.name)
            );
          }

          matchedCategoryIds = matchedCategoryDocs.map((c) => c._id);
        }

        // Construct search conditions for remaining query
        const searchOrConditions = [];
        const escapedRemaining = escapeRegex(remainingQuery);

        searchOrConditions.push({ name: { $regex: escapedRemaining, $options: "i" } });
        searchOrConditions.push({ description: { $regex: escapedRemaining, $options: "i" } });
        searchOrConditions.push({ subcategory: { $regex: escapedRemaining, $options: "i" } });
        searchOrConditions.push({ league: { $regex: escapedRemaining, $options: "i" } });
        searchOrConditions.push({ team: { $regex: escapedRemaining, $options: "i" } });
        searchOrConditions.push({ sport: { $regex: escapedRemaining, $options: "i" } });
        searchOrConditions.push({ merchType: { $regex: escapedRemaining, $options: "i" } });

        if (!filter.brand) {
          searchOrConditions.push({ brand: { $regex: escapedRemaining, $options: "i" } });
        }

        variantList.forEach((variant) => {
          if (variant.length < 2) return;
          const esc = escapeRegex(variant);
          searchOrConditions.push({ name: { $regex: esc, $options: "i" } });
          searchOrConditions.push({ description: { $regex: esc, $options: "i" } });
          searchOrConditions.push({ subcategory: { $regex: esc, $options: "i" } });
          if (!filter.brand) {
            searchOrConditions.push({ brand: { $regex: esc, $options: "i" } });
          }
        });

        if (matchedCategoryIds.length > 0) {
          searchOrConditions.push({ category: { $in: matchedCategoryIds } });
          searchOrConditions.push({ categories: { $in: matchedCategoryIds } });
        }

        if (searchTokens.length > 1) {
          searchTokens.forEach((tok) => {
            if (tok.length < 2) return;
            const escTok = escapeRegex(tok);
            searchOrConditions.push({ name: { $regex: escTok, $options: "i" } });
            searchOrConditions.push({ subcategory: { $regex: escTok, $options: "i" } });
            searchOrConditions.push({ league: { $regex: escTok, $options: "i" } });
            searchOrConditions.push({ team: { $regex: escTok, $options: "i" } });
          });
        }

        if (filter.$or) {
          filter.$and = [{ $or: filter.$or }, { $or: searchOrConditions }];
          delete filter.$or;
        } else {
          filter.$or = searchOrConditions;
        }
      } else {
        // remainingQuery is empty (user searched only e.g. "men", "women", "black", "nike")
        if (detectedColor && !detectedGender && !filter.brand) {
          const escCol = escapeRegex(cleanSearch);
          const colorOrConditions = [
            { color: { $regex: `^${escCol}$`, $options: "i" } },
            { color: { $regex: escCol, $options: "i" } },
            { name: { $regex: escCol, $options: "i" } },
            { description: { $regex: escCol, $options: "i" } },
          ];
          if (filter.$or) {
            filter.$and = [{ $or: filter.$or }, { $or: colorOrConditions }];
            delete filter.$or;
          } else {
            filter.$or = colorOrConditions;
          }
        }
      }
    }

    /*
    CATEGORY
    */

    if (category) {
      let categoryConditions = [];
      if (mongoose.Types.ObjectId.isValid(category)) {
        const catObjId = new mongoose.Types.ObjectId(category);
        const catDoc = await Category.findById(catObjId).select("name");
        if (
          catDoc &&
          catDoc.name?.toLowerCase() === "running"
        ) {
          const relatedCats = await Category.find({
            $or: [
              { _id: catObjId },
              { name: /^running /i },
            ],
          }).select("_id");
          const relatedIds = relatedCats.map((c) => c._id);
          categoryConditions = [
            { category: { $in: relatedIds } },
            { categories: { $in: relatedIds } },
          ];
        } else {
          categoryConditions = [
            { category: catObjId },
            { categories: catObjId },
          ];
        }
      } else {
        const cleanName = String(category).replace(/-/g, " ").trim();
        const escapedName = cleanName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

        // Look up category by exact or normalized name
        const matchedCategories = await Category.find({
          $or: [
            { name: { $regex: `^${escapedName}$`, $options: "i" } },
            { name: cleanName },
            ...(cleanName.toLowerCase() === "running"
              ? [
                  { name: /^running /i },
                ]
              : []),
          ],
        }).select("_id");

        const matchedIds = matchedCategories.map((c) => c._id);

        if (matchedIds.length > 0) {
          categoryConditions = [
            { category: { $in: matchedIds } },
            { categories: { $in: matchedIds } },
          ];
        } else {
          // Only fallback to title regex if no category exists in DB with that name
          filter.name = { $regex: cleanName, $options: "i" };
        }
      }

      if (categoryConditions.length > 0) {
        if (filter.$or) {
          filter.$and = (filter.$and || []).concat([
            { $or: filter.$or },
            { $or: categoryConditions },
          ]);
          delete filter.$or;
        } else {
          filter.$or = categoryConditions;
        }
      }
    }

    /*
    SUBCATEGORY
    */

    if (subcategory) {
      const cleanSub = escapeRegex(String(subcategory).trim()).replace(/['’]/g, "['’]");
      filter.subcategory = {
        $regex: `^${cleanSub}$`,
        $options: "i",
      };
    }

    /*
    BRAND
    */

    if (brand) {
      filter.brand = {
        $regex: brand,
        $options: "i",
      };
    }

    /*
    SIZE
    */

    if (size) {
      filter.size = size;
    }

    /*
    COLOR
    */

    if (color) {
      filter.color = color;
    }

    /*
    FAN GEAR & CUSTOMIZATION FILTERS
    */

    const sportFilter = buildMultiRegexFilter(sport);
    if (sportFilter) filter.sport = sportFilter;

    const leagueFilter = buildMultiRegexFilter(league);
    if (leagueFilter) filter.league = leagueFilter;

    const teamFilter = buildMultiRegexFilter(team);
    if (teamFilter) filter.team = teamFilter;

    const merchTypeFilter = buildMultiRegexFilter(merchType);
    if (merchTypeFilter) filter.merchType = merchTypeFilter;

    const kitTypeFilter = buildMultiRegexFilter(kitType);
    if (kitTypeFilter) filter.kitType = kitTypeFilter;

    const seasonFilter = buildMultiRegexFilter(season);
    if (seasonFilter) filter.season = seasonFilter;

    if (customizableOnly === "true" || customizableOnly === true) {
      filter["customizationConfig.isCustomizable"] = true;
    }

    /*
    PRICE
    */

    if (minPrice !== undefined || maxPrice !== undefined) {
      filter.price = {};

      if (minPrice !== undefined && minPrice !== "") {
        filter.price.$gte = Number(minPrice);
      }

      if (maxPrice !== undefined && maxPrice !== "") {
        filter.price.$lte = Number(maxPrice);
      }
    }

    /*
    PAGINATION
    */

    const pageNumber = Math.max(Number(page) || 1, 1);

    const limitNumber = Math.max(Number(limit) || 12, 1);

    const skip = (pageNumber - 1) * limitNumber;

    /*
    SORT
    */

    let sortOption = {
      createdAt: -1,
    };

    if (sort === "price_low") {
      sortOption = {
        price: 1,
      };
    }

    if (sort === "price_high") {
      sortOption = {
        price: -1,
      };
    }

    if (sort === "newest") {
      sortOption = {
        createdAt: -1,
      };
    }

    if (sort === "name_asc") {
      sortOption = {
        name: 1,
      };
    }

    if (sort === "name_desc") {
      sortOption = {
        name: -1,
      };
    }

    /*
    RELEVANCE SCORING VS DIRECT DB SORTING
    */
    const hasExplicitSort =
      sort === "price_low" ||
      sort === "price_high" ||
      sort === "newest" ||
      sort === "name_asc" ||
      sort === "name_desc";

    let totalProducts = 0;
    let products = [];

    if (isSearching && (!hasExplicitSort || sort === "relevant")) {
      // Fetch all matching products to score relevance
      const allMatching = await Product.find(filter)
        .populate("category", "name image")
        .populate("categories", "name image")
        .lean();

      const scoringQuery =
        remainingQuery && remainingQuery.length > 0
          ? remainingQuery
          : cleanSearch;
      const scoringTokens =
        searchTokens && searchTokens.length > 0
          ? searchTokens
          : [scoringQuery];

      // Score and rank
      const scoredProducts = allMatching.map((p) => {
        const score = calculateRelevance(
          p,
          scoringQuery,
          scoringTokens,
          matchedCategoryIds
        );
        return { product: p, score };
      });

      scoredProducts.sort((a, b) => {
        if (b.score !== a.score) {
          return b.score - a.score;
        }
        return (
          new Date(b.product.createdAt || 0) - new Date(a.product.createdAt || 0)
        );
      });

      totalProducts = scoredProducts.length;
      products = scoredProducts
        .slice(skip, skip + limitNumber)
        .map((item) => item.product);
    } else {
      const [totalCount, productList] = await Promise.all([
        Product.countDocuments(filter),
        Product.find(filter)
          .populate("category", "name image")
          .populate("categories", "name image")
          .sort(sortOption)
          .skip(skip)
          .limit(limitNumber)
          .lean(),
      ]);
      totalProducts = totalCount;
      products = productList;
    }

    /*
    TOTAL PAGES
    */

    // Synchronize offer statuses and evaluate active promotions for products
    try {
      await syncOfferStatuses();
      const now = new Date();
      const activeOffers = await Offer.find({
        isActive: true,
        status: "active",
        startDate: { $lte: now },
        endDate: { $gte: now },
      })
        .sort({ priority: -1 })
        .lean();

      if (activeOffers.length > 0 && products.length > 0) {
        products = products.map((prod) => {
          const bestOffer = calculateBestOfferForProduct(prod, activeOffers);
          if (bestOffer) {
            const hasExistingDiscount = prod.discountPrice > 0 && prod.discountPrice < prod.price;
            const currentEffPrice = hasExistingDiscount ? prod.discountPrice : prod.price;

            if (bestOffer.discountedPrice < currentEffPrice || !hasExistingDiscount) {
              return {
                ...prod,
                originalPrice: prod.price,
                discountPrice: bestOffer.discountedPrice,
                discountPercent: bestOffer.discountPercent,
                onSale: true,
                appliedOffer: bestOffer,
              };
            }
            return {
              ...prod,
              appliedOffer: bestOffer,
            };
          }
          return prod;
        });
      }
    } catch (offerErr) {
      console.warn("Could not evaluate active offers in getProducts:", offerErr.message);
    }

    const totalPages = Math.ceil(totalProducts / limitNumber);

    /*
    RESPONSE
    */

    return res.status(200).json({
      totalProducts,
      totalPages,
      currentPage: pageNumber,
      limit: limitNumber,
      products,
      categories: matchedCategoryDocs,
    });
  } catch (error) {
    console.error("Get Products Error:", error);

    return res.status(500).json({
      message: error.message,
    });
  }
};

/*
========================================
GET PRODUCT BY ID
========================================
*/

const getProductById = async (req, res) => {
  try {
    const { id } = req.params;

    const product = await Product.findById(id)
      .populate("category", "name image")
      .populate("categories", "name image");

    if (!product) {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    const originalPrice = Number(product.price || 0);
    let currentPrice = Number(product.discountPrice > 0 ? product.discountPrice : originalPrice);
    let appliedOffer = null;

    try {
      await syncOfferStatuses();
      const now = new Date();
      const activeOffers = await Offer.find({
        isActive: true,
        status: "active",
        startDate: { $lte: now },
        endDate: { $gte: now },
      })
        .sort({ priority: -1 })
        .lean();

      if (activeOffers.length > 0) {
        const prodObj = product.toObject ? product.toObject() : product;
        appliedOffer = calculateBestOfferForProduct(prodObj, activeOffers);
        if (appliedOffer) {
          const hasExistingDiscount = product.discountPrice > 0 && product.discountPrice < originalPrice;
          if (appliedOffer.discountedPrice < currentPrice || !hasExistingDiscount) {
            currentPrice = appliedOffer.discountedPrice;
            product.discountPrice = appliedOffer.discountedPrice;
            product.discountPercent = appliedOffer.discountPercent;
            product.onSale = true;
          }
        }
      }
    } catch (offerErr) {
      console.warn("Could not evaluate active offers in getProductById:", offerErr.message);
    }
    let previousPrice = Number(product.previousPrice || 0);

    if (!previousPrice) {
      if (originalPrice > currentPrice) {
        previousPrice = Math.round(currentPrice + (originalPrice - currentPrice) * 0.4);
      } else {
        previousPrice = originalPrice;
      }
    }

    const priceDrop = previousPrice > currentPrice ? previousPrice - currentPrice : 0;
    const totalSavings = originalPrice > currentPrice ? originalPrice - currentPrice : 0;
    const discountPercent = originalPrice > 0 ? Math.round(((originalPrice - currentPrice) / originalPrice) * 100) : 0;

    let history = Array.isArray(product.priceHistory) && product.priceHistory.length > 0
      ? product.priceHistory.map((h) => (h.toObject ? h.toObject() : { ...h }))
      : [];

    if (history.length > 0) {
      const last = history[history.length - 1];
      const lastEff = Number(last.effectivePrice || last.discountPrice || last.price || 0);
      if (lastEff !== currentPrice && currentPrice > 0) {
        history.push({
          price: originalPrice,
          discountPrice: currentPrice,
          effectivePrice: currentPrice,
          effectiveDate: new Date(),
          reason: "Current selling price",
        });
      }
    } else {
      const now = Date.now();
      history = [
        {
          price: originalPrice,
          discountPrice: 0,
          effectivePrice: originalPrice,
          effectiveDate: new Date(now - 45 * 86400000),
          reason: "Original launch price",
        },
        {
          price: originalPrice,
          discountPrice: previousPrice,
          effectivePrice: previousPrice,
          effectiveDate: new Date(now - 15 * 86400000),
          reason: "Previous season pricing",
        },
        {
          price: originalPrice,
          discountPrice: currentPrice,
          effectivePrice: currentPrice,
          effectiveDate: new Date(),
          reason: "Current promotional offer",
        },
      ];
    }

    const allEffPrices = history.map((h) => h.effectivePrice || h.price).concat([currentPrice]);
    const lowestPrice = product.lowestPriceIn30Days || Math.min(...allEffPrices);
    const highestPrice = product.highestPriceIn30Days || Math.max(...allEffPrices);

    const priceComparison = {
      originalPrice,
      currentPrice,
      appliedOffer,
      previousPrice,
      priceDrop,
      totalSavings,
      discountPercent,
      lowestPriceIn30Days: lowestPrice,
      highestPriceIn30Days: highestPrice,
      isLowestPrice: currentPrice <= lowestPrice,
      history,
    };

    const prodData = product.toObject ? product.toObject() : { ...product };
    if (appliedOffer) {
      prodData.appliedOffer = appliedOffer;
    }

    return res.status(200).json({
      product: prodData,
      priceComparison,
    });
  } catch (error) {
    console.error("Get Product Error:", error);

    return res.status(500).json({
      message: error.message,
    });
  }
};

const getPriceHistory = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await Product.findById(id).select(
      "name price discountPrice previousPrice priceHistory lowestPriceIn30Days highestPriceIn30Days"
    );

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    const originalPrice = Number(product.price || 0);
    const currentPrice = Number(
      product.discountPrice > 0 ? product.discountPrice : originalPrice
    );
    const prev =
      product.previousPrice ||
      (originalPrice > currentPrice
        ? Math.round(currentPrice + (originalPrice - currentPrice) * 0.4)
        : originalPrice);

    let history =
      Array.isArray(product.priceHistory) && product.priceHistory.length > 0
        ? product.priceHistory.map((h) => (h.toObject ? h.toObject() : { ...h }))
        : [];

    if (history.length > 0) {
      const last = history[history.length - 1];
      const lastEff = Number(last.effectivePrice || last.discountPrice || last.price || 0);
      if (lastEff !== currentPrice && currentPrice > 0) {
        history.push({
          price: originalPrice,
          discountPrice: currentPrice,
          effectivePrice: currentPrice,
          effectiveDate: new Date(),
          reason: "Current selling price",
        });
      }
    } else {
      const now = Date.now();
      history = [
        {
          price: originalPrice,
          discountPrice: 0,
          effectivePrice: originalPrice,
          effectiveDate: new Date(now - 45 * 86400000),
          reason: "Original launch price",
        },
        {
          price: originalPrice,
          discountPrice: prev,
          effectivePrice: prev,
          effectiveDate: new Date(now - 15 * 86400000),
          reason: "Previous season pricing",
        },
        {
          price: originalPrice,
          discountPrice: currentPrice,
          effectivePrice: currentPrice,
          effectiveDate: new Date(),
          reason: "Current promotional offer",
        },
      ];
    }

    return res.status(200).json({
      productName: product.name,
      originalPrice,
      currentPrice,
      previousPrice: prev,
      priceHistory: history,
      lowestPrice:
        product.lowestPriceIn30Days ||
        Math.min(...history.map((h) => h.effectivePrice || h.price)),
      highestPrice:
        product.highestPriceIn30Days ||
        Math.max(...history.map((h) => h.effectivePrice || h.price)),
    });
  } catch (error) {
    console.error("Get Price History Error:", error);
    return res.status(500).json({ message: error.message });
  }
};

/*
========================================
UPDATE PRODUCT
========================================
*/

const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;

    /*
    FIND PRODUCT
    */

    const product = await Product.findById(id);

    if (!product) {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    const oldStock = Number(product.stock || 0);

    /*
    REQUEST DATA
    */

    const {
      name,
      description,
      price,
      discountPrice,
      discountPercent,
      review,
      onSale,
      category,
      categories,
      subcategory,
      stock,
      brand,
      gender,
      size,
      color,
      isActive,
      existingImages,
      existingFrames360,
      view360,
    } = req.body;

    /*
    OLD CATEGORY
    */

    const oldCategory = product.category;

    /*
    BASIC FIELDS
    */

    if (name !== undefined) {
      product.name = String(toScalar(name, product.name)).trim();
    }

    if (description !== undefined) {
      product.description = String(toScalar(description, product.description)).trim();
    }

    const oldPrice = Number(product.price || 0);
    const oldDiscountPrice = Number(product.discountPrice || 0);
    const oldEffective = oldDiscountPrice > 0 ? oldDiscountPrice : oldPrice;

    if (price !== undefined) {
      product.price = Number(toScalar(price, product.price));
    }

    if (discountPrice !== undefined) {
      product.discountPrice = Number(toScalar(discountPrice, 0));
    }

    const newEffective = product.discountPrice > 0 ? product.discountPrice : product.price;
    if (oldEffective > 0 && newEffective !== oldEffective) {
      product.previousPrice = oldEffective;
      if (!Array.isArray(product.priceHistory)) {
        product.priceHistory = [];
      }
      product.priceHistory.push({
        price: oldPrice,
        discountPrice: oldDiscountPrice,
        effectivePrice: oldEffective,
        effectiveDate: new Date(),
        reason: req.body.priceReason ? String(toScalar(req.body.priceReason)).trim() : "Price update",
      });
      const allEff = product.priceHistory.map((h) => h.effectivePrice || h.price).concat([newEffective]);
      product.lowestPriceIn30Days = Math.min(...allEff);
      product.highestPriceIn30Days = Math.max(...allEff);
    }

    if (discountPercent !== undefined) {
      product.discountPercent = Number(toScalar(discountPercent, 0));
    }

    if (onSale !== undefined) {
      const saleVal = toScalar(onSale);
      product.onSale = saleVal === true || saleVal === "true";
    }

    if (categories !== undefined || category !== undefined) {
      const catList = normalizeArray(categories || category);
      if (catList.length > 0) {
        product.categories = catList;
        product.category = catList[0];
      }
    }

    if (subcategory !== undefined) {
      product.subcategory = String(toScalar(subcategory, "")).trim();
    }

    if (stock !== undefined) {
      product.stock = Number(toScalar(stock, 0));
    }

    if (brand !== undefined) {
      product.brand = String(toScalar(brand, "Decathlon")).trim();
    }

    if (gender !== undefined) {
      product.gender = String(toScalar(gender, "Unisex")).trim();
    }

    if (req.body.sport !== undefined) {
      product.sport = String(toScalar(req.body.sport, "")).trim();
    }

    if (req.body.league !== undefined) {
      product.league = String(toScalar(req.body.league, "")).trim();
    }

    if (req.body.team !== undefined) {
      product.team = String(toScalar(req.body.team, "")).trim();
    }

    if (req.body.merchType !== undefined) {
      product.merchType = String(toScalar(req.body.merchType, "")).trim();
    }

    if (req.body.kitType !== undefined) {
      product.kitType = String(toScalar(req.body.kitType, "")).trim();
    }

    if (req.body.season !== undefined) {
      product.season = String(toScalar(req.body.season, "")).trim();
    }

    if (req.body.customizationConfig !== undefined) {
      const normalizedCustom = normalizeCustomizationConfig(req.body.customizationConfig);
      if (normalizedCustom) {
        product.customizationConfig = normalizedCustom;
      }
    }

    /*
    SIZE, COLOR & VARIANTS
    */

    if (size !== undefined) {
      product.size = normalizeArray(size);
    }

    if (color !== undefined) {
      product.color = normalizeArray(color);
    }

    if (req.body.variants !== undefined) {
      const parsedVariants = normalizeVariants(
        req.body.variants,
        product.discountPrice > 0 ? product.discountPrice : product.price
      );
      product.variants = parsedVariants;
      if (parsedVariants.length > 0) {
        product.stock = parsedVariants.reduce((sum, v) => sum + v.stock, 0);
        if (size === undefined) {
          product.size = [...new Set(parsedVariants.map((v) => v.size).filter(Boolean))];
        }
        if (color === undefined) {
          product.color = [...new Set(parsedVariants.map((v) => v.color).filter(Boolean))];
        }
      }
    }

    /*
    ACTIVE STATUS & PRODUCT STATUS
    */

    if (req.body.publishAt !== undefined) {
      const val = toScalar(req.body.publishAt);
      product.publishAt =
        !val || String(val).trim() === "" || val === "null" ? null : new Date(val);
    }
    if (req.body.unpublishAt !== undefined) {
      const val = toScalar(req.body.unpublishAt);
      product.unpublishAt =
        !val || String(val).trim() === "" || val === "null" ? null : new Date(val);
    }

    if (
      product.publishAt &&
      product.unpublishAt &&
      !Number.isNaN(new Date(product.publishAt).getTime()) &&
      !Number.isNaN(new Date(product.unpublishAt).getTime()) &&
      new Date(product.unpublishAt) <= new Date(product.publishAt)
    ) {
      return res.status(400).json({
        message: "Unpublish date must be after the scheduled publish date",
      });
    }

    if (req.body.status !== undefined) {
      const rawStatus = String(toScalar(req.body.status, "active")).trim().toLowerCase();
      if (["active", "draft", "scheduled", "archived"].includes(rawStatus)) {
        if (rawStatus === "scheduled") {
          if (!product.publishAt || Number.isNaN(new Date(product.publishAt).getTime())) {
            return res.status(400).json({
              message: "Scheduled launch date & time is required when status is Scheduled",
            });
          }
          if (new Date(product.publishAt) <= new Date()) {
            product.status = "active";
            product.isActive = true;
          } else {
            product.status = "scheduled";
            product.isActive = false;
          }
        } else {
          product.status = rawStatus;
          product.isActive = rawStatus === "active";
        }
      }
    } else if (isActive !== undefined) {
      const activeVal = toScalar(isActive);
      product.isActive = activeVal === true || activeVal === "true";
      product.status = product.isActive ? "active" : "draft";
    }

    /*
    ========================================
    EXISTING IMAGES
    ========================================
    */

    let remainingImages = product.images || [];

    if (existingImages !== undefined) {
      try {
        if (typeof existingImages === "string") {
          if (existingImages.trim() === "") {
            remainingImages = [];
          } else {
            remainingImages = JSON.parse(existingImages);
          }
        } else {
          remainingImages = existingImages;
        }

        if (!Array.isArray(remainingImages)) {
          remainingImages = [];
        }
      } catch (error) {
        return res.status(400).json({
          message: "Invalid existingImages data",
        });
      }
    }

    /*
    ========================================
    NEW IMAGES
    ========================================
    */

    const newImageFiles = extractUploadedFiles(req.files, "images");
    if (newImageFiles.length > 0) {
      console.log(`Uploading ${newImageFiles.length} new image(s)...`);

      const newImages = await getMultipleImageUrls(newImageFiles, "products");

      remainingImages = [...remainingImages, ...newImages];
    }

    /*
    ========================================
    360° VIEWER FRAMES
    ========================================
    */

    let remainingFrames360 = Array.isArray(product.view360?.frames)
      ? product.view360.frames
      : [];

    if (existingFrames360 !== undefined) {
      try {
        remainingFrames360 = parseJsonArrayField(existingFrames360, []);
      } catch (error) {
        return res.status(400).json({
          message: "Invalid existingFrames360 data",
        });
      }
    }

    const newFrame360Files = extractUploadedFiles(req.files, "frames360");
    const uploadedFrames360 =
      newFrame360Files.length > 0
        ? await getMultipleImageUrls(newFrame360Files, "products/360")
        : [];

    if (
      existingFrames360 !== undefined ||
      uploadedFrames360.length > 0 ||
      view360 !== undefined
    ) {
      product.view360 = buildView360Payload(
        view360,
        remainingFrames360,
        uploadedFrames360,
        product.view360 || {}
      );
    }

    /*
    ========================================
    SAVE IMAGES
    ========================================
    */

    product.images = remainingImages;

    /*
    ========================================
    SAVE PRODUCT
    ========================================
    */

    await product.save();

    let restockResult = null;
    if (stock !== undefined) {
      checkAndNotifyLowStock(product);

      // Trigger restock alerts if stock transitioned from <= 0 to > 0
      if (oldStock <= 0 && Number(product.stock || 0) > 0) {
        try {
          restockResult = await notifyRestockedSubscribers(product, oldStock);
          console.log(
            `📢 Restock alert sent for "${product.name}": ${restockResult?.notifiedCount || 0} subscriber(s) notified.`
          );
        } catch (restockErr) {
          console.error("Restock notification error in updateProduct:", restockErr);
        }
      }
    }

    // Trigger price drop alerts if effective selling price decreased
    if (oldEffective > 0 && newEffective < oldEffective) {
      try {
        checkAndNotifyPriceDrop(product, oldEffective, newEffective).then((res) => {
          if (res?.notifiedCount > 0) {
            console.log(
              `🔥 Price drop alert sent for "${product.name}": ${res.notifiedCount} subscriber(s) notified.`
            );
          }
        });
      } catch (priceDropErr) {
        console.error("Price drop notification error in updateProduct:", priceDropErr);
      }
    }

    /*
    ========================================
    REALTIME UPDATE
    ========================================
    */

    emitProductUpdate("product_updated", product);

    emitHomepageUpdate("product_updated", {
      productId: product._id,
      categoryId: product.category,
      oldCategoryId: oldCategory,
      isActive: product.isActive,
      product,
    });

    /*
    ========================================
    RESPONSE
    ========================================
    */

    clearCategoriesCache();

    return res.status(200).json({
      message: "Product updated successfully",
      product,
      ...(restockResult && restockResult.notifiedCount !== undefined
        ? {
            restockNotification: {
              triggered: true,
              subscriberCount: restockResult.notifiedCount,
            },
          }
        : {}),
    });
  } catch (error) {
    console.error("Update Product Error:", error);

    return res.status(500).json({
      message: error.message,
    });
  }
};

/*
========================================
DELETE PRODUCT
========================================
*/

const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;

    const product = await Product.findById(id);

    if (!product) {
      return res.status(404).json({
        message: "Product not found",
      });
    }

    const categoryId = product.category;

    await Product.findByIdAndDelete(id);

    /*
    REALTIME UPDATE
    */

    emitProductUpdate("product_deleted", {
      _id: id,
      productId: id,
      categoryId,
    });

    emitHomepageUpdate("product_deleted", {
      productId: id,
      categoryId,
    });

    clearCategoriesCache();

    return res.status(200).json({
      message: "Product deleted successfully",
    });
  } catch (error) {
    console.error("Delete Product Error:", error);

    return res.status(500).json({
      message: error.message,
    });
  }
};

/*
========================================
GET RELATED PRODUCTS
GET /api/products/:id/related or /products/:productId/related
========================================
*/

const getRelatedProducts = async (req, res) => {
  try {
    const productId = req.params.productId || req.params.id;

    if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    const currentProduct = await Product.findById(productId);

    if (!currentProduct) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 6, 4), 8);

    // Build category list from primary category and categories array
    const categoryIds = [];
    if (currentProduct.category) {
      categoryIds.push(currentProduct.category.toString());
    }
    if (Array.isArray(currentProduct.categories)) {
      currentProduct.categories.forEach((cat) => {
        if (cat) categoryIds.push(cat.toString());
      });
    }
    const uniqueCategoryIds = [...new Set(categoryIds)];

    const currentSubcategory = String(currentProduct.subcategory || "").trim().toLowerCase();
    const currentGender = String(currentProduct.gender || "Unisex").trim().toLowerCase();
    const currentPrice = Number(currentProduct.price || 0);

    // Find candidate products: active, not deleted, excluding current product
    const candidateQuery = {
      _id: { $ne: currentProduct._id },
      isActive: { $ne: false },
    };

    // Filter candidates matching category or subcategory
    const orConditions = [];
    if (uniqueCategoryIds.length > 0) {
      orConditions.push({ category: { $in: uniqueCategoryIds } });
      orConditions.push({ categories: { $in: uniqueCategoryIds } });
    }
    if (currentSubcategory) {
      orConditions.push({ subcategory: new RegExp(`^${escapeRegex(currentSubcategory)}$`, "i") });
    }

    if (orConditions.length > 0) {
      candidateQuery.$or = orConditions;
    }

    let candidates = await Product.find(candidateQuery)
      .populate("category", "name")
      .populate("categories", "name")
      .lean();

    // Fallback: if fewer candidates found than limit, pull broader active products
    if (candidates.length < limit) {
      const existingIds = [currentProduct._id, ...candidates.map((c) => c._id)];
      const fallbackProducts = await Product.find({
        _id: { $nin: existingIds },
        isActive: { $ne: false },
      })
        .populate("category", "name")
        .populate("categories", "name")
        .limit(limit - candidates.length)
        .lean();

      candidates = [...candidates, ...fallbackProducts];
    }

    // Score and rank candidates based on priority:
    // 1. Same category
    // 2. Same subcategory
    // 3. Same gender
    // 4. In-stock products
    // 5. Similar price range
    const scoredCandidates = candidates.map((item) => {
      let score = 0;

      // 1. Category match (+5 for primary, +4 for array)
      const itemCat = item.category ? (item.category._id || item.category).toString() : "";
      const itemCats = Array.isArray(item.categories)
        ? item.categories.map((c) => (c._id || c).toString())
        : [];

      if (uniqueCategoryIds.includes(itemCat)) {
        score += 5;
      } else if (itemCats.some((c) => uniqueCategoryIds.includes(c))) {
        score += 4;
      }

      // 2. Subcategory match (+4)
      const itemSub = String(item.subcategory || "").trim().toLowerCase();
      if (currentSubcategory && itemSub && itemSub === currentSubcategory) {
        score += 4;
      }

      // 3. Gender match (+3 exact, +2 unisex)
      const itemGender = String(item.gender || "Unisex").trim().toLowerCase();
      if (itemGender === currentGender) {
        score += 3;
      } else if (itemGender === "unisex" || currentGender === "unisex") {
        score += 2;
      }

      // 4. In-stock products (+2)
      if (Number(item.stock || 0) > 0) {
        score += 2;
      }

      // 5. Similar price range (+2 for within 30%, +1 for within 50%)
      if (currentPrice > 0 && item.price > 0) {
        const priceDiffRatio = Math.abs(item.price - currentPrice) / currentPrice;
        if (priceDiffRatio <= 0.3) {
          score += 2;
        } else if (priceDiffRatio <= 0.5) {
          score += 1;
        }
      }

      return { product: item, score };
    });

    // Sort by score descending, then by averageRating/review descending
    scoredCandidates.sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      const ratingB = Number(b.product.averageRating || b.product.review || 0);
      const ratingA = Number(a.product.averageRating || a.product.review || 0);
      return ratingB - ratingA;
    });

    // Limit to requested count (clamped 4-8)
    const finalProducts = scoredCandidates.slice(0, limit).map((sc) => sc.product);

    return res.status(200).json({
      success: true,
      count: finalProducts.length,
      products: finalProducts,
    });
  } catch (error) {
    console.error("Get Related Products Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch related products",
    });
  }
};

/*
========================================
BULK UPDATE / DELETE PRODUCTS (ADMIN)
========================================
*/

const bulkUpdateProducts = async (req, res) => {
  try {
    const { productIds, action, value } = req.body || {};

    if (!Array.isArray(productIds) || productIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please select at least one product",
      });
    }

    const validIds = productIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid product IDs provided",
      });
    }

    let modifiedCount = 0;

    if (action === "delete") {
      const result = await Product.deleteMany({ _id: { $in: validIds } });
      modifiedCount = result.deletedCount || 0;
    } else if (action === "activate") {
      const result = await Product.updateMany(
        { _id: { $in: validIds } },
        { $set: { isActive: true, status: "active" } }
      );
      modifiedCount = result.modifiedCount ?? result.matchedCount ?? 0;
    } else if (action === "draft" || action === "deactivate") {
      const result = await Product.updateMany(
        { _id: { $in: validIds } },
        { $set: { isActive: false, status: "draft" } }
      );
      modifiedCount = result.modifiedCount ?? result.matchedCount ?? 0;
    } else if (action === "stock") {
      const parsedStock = Number(value);
      if (!Number.isFinite(parsedStock) || parsedStock < 0) {
        return res.status(400).json({
          success: false,
          message: "Stock must be a non-negative number",
        });
      }
      const result = await Product.updateMany(
        { _id: { $in: validIds } },
        { $set: { stock: Math.floor(parsedStock) } }
      );
      modifiedCount = result.modifiedCount ?? result.matchedCount ?? 0;
    } else if (action === "category") {
      if (!value || !mongoose.Types.ObjectId.isValid(value)) {
        return res.status(400).json({
          success: false,
          message: "Valid category ID is required",
        });
      }
      const result = await Product.updateMany(
        { _id: { $in: validIds } },
        { $set: { category: value, categories: [value] } }
      );
      modifiedCount = result.modifiedCount ?? result.matchedCount ?? 0;
    } else {
      return res.status(400).json({
        success: false,
        message: "Unsupported bulk action",
      });
    }

    emitProductUpdate("products_updated", { action, count: modifiedCount });
    emitHomepageUpdate();

    return res.status(200).json({
      success: true,
      message:
        action === "delete"
          ? `${modifiedCount} product(s) deleted`
          : `${modifiedCount} product(s) updated`,
      count: modifiedCount,
    });
  } catch (error) {
    console.error("Bulk Update Products Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to perform bulk product action",
    });
  }
};

/*
========================================
GET FAN GEAR FACETS (LEAGUES, TEAMS, MERCH TYPES)
========================================
*/

const getFanGearFacets = async (req, res) => {
  try {
    const baseMatch = {
      isActive: true,
      $or: [
        { league: { $ne: "" } },
        { team: { $ne: "" } },
        { merchType: { $ne: "" } },
        { "customizationConfig.isCustomizable": true },
      ],
    };

    const [leagueTeamAgg, sportAgg, merchAgg, seasonAgg, customizableCount] =
      await Promise.all([
        Product.aggregate([
          { $match: { isActive: true, league: { $ne: "" } } },
          {
            $group: {
              _id: { league: "$league", team: "$team" },
              count: { $sum: 1 },
            },
          },
          { $sort: { "_id.league": 1, "_id.team": 1 } },
        ]),
        Product.aggregate([
          { $match: { isActive: true, sport: { $ne: "" } } },
          { $group: { _id: "$sport", count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
        ]),
        Product.aggregate([
          { $match: { isActive: true, merchType: { $ne: "" } } },
          { $group: { _id: "$merchType", count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
        ]),
        Product.aggregate([
          { $match: { isActive: true, season: { $ne: "" } } },
          { $group: { _id: "$season", count: { $sum: 1 } } },
          { $sort: { _id: -1 } },
        ]),
        Product.countDocuments({
          isActive: true,
          "customizationConfig.isCustomizable": true,
        }),
      ]);

    const leagueMap = new Map();
    const teamsList = [];

    for (const row of leagueTeamAgg) {
      const leagueName = row._id?.league || "";
      const teamName = row._id?.team || "";
      if (!leagueName) continue;

      if (!leagueMap.has(leagueName)) {
        leagueMap.set(leagueName, { name: leagueName, count: 0, teams: [] });
      }
      const entry = leagueMap.get(leagueName);
      entry.count += row.count;
      if (teamName) {
        entry.teams.push({ name: teamName, count: row.count });
        teamsList.push({ name: teamName, league: leagueName, count: row.count });
      }
    }

    // Also include teams that might not have a league set
    const orphanTeams = await Product.aggregate([
      { $match: { isActive: true, team: { $ne: "" }, league: "" } },
      { $group: { _id: "$team", count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);
    for (const row of orphanTeams) {
      if (row._id) {
        teamsList.push({ name: row._id, league: "", count: row.count });
      }
    }

    return res.status(200).json({
      success: true,
      hasFanGear:
        leagueMap.size > 0 ||
        teamsList.length > 0 ||
        merchAgg.length > 0 ||
        customizableCount > 0,
      leagues: Array.from(leagueMap.values()),
      teams: teamsList,
      sports: sportAgg.map((r) => ({ name: r._id, count: r.count })),
      merchTypes: merchAgg.map((r) => ({ name: r._id, count: r.count })),
      seasons: seasonAgg.map((r) => ({ name: r._id, count: r.count })),
      customizableCount,
      _matchedAny: Boolean(baseMatch),
    });
  } catch (error) {
    console.error("Get Fan Gear Facets Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch fan gear facets",
    });
  }
};

/*
========================================
EXPORT
========================================
*/

export {
  createProduct,
  getProducts,
  getFanGearFacets,
  getProductById,
  getPriceHistory,
  updateProduct,
  deleteProduct,
  bulkUpdateProducts,
  getRelatedProducts,
};
