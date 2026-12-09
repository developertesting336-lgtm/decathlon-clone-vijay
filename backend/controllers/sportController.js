import Sport, { slugifySport } from "../models/Sport.js";
import Product from "../models/Product.js";
import Category from "../models/Category.js";
import KitBundle from "../models/KitBundle.js";
import { getSingleImageUrl } from "../utils/uploadToCloudinary.js";

const escapeRegex = (str = "") =>
  String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parseJsonField = (raw, fallback) => {
  if (raw === undefined || raw === null || raw === "") return fallback;
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

const normalizeSkillLevels = (raw) => {
  const arr = parseJsonField(raw, []);
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item) => item && String(item.label || "").trim())
    .map((item) => ({
      label: String(item.label).trim(),
      description: String(item.description || "").trim(),
      filterTag: String(item.filterTag || "").trim(),
    }));
};

const normalizeBuyingGuides = (raw) => {
  const arr = parseJsonField(raw, []);
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item) => item && String(item.title || "").trim())
    .map((item) => ({
      title: String(item.title).trim(),
      summary: String(item.summary || "").trim(),
      tips: Array.isArray(item.tips)
        ? item.tips.map((t) => String(t || "").trim()).filter(Boolean)
        : [],
    }));
};

const normalizeIdArray = (raw) => {
  const arr = parseJsonField(raw, []);
  if (!Array.isArray(arr)) return [];
  return arr.map((id) => String(id || "").trim()).filter(Boolean);
};

const getMatchingCategoryIdsForSport = async (sportName) => {
  const escaped = escapeRegex(sportName);
  if (!escaped) return [];
  const wordRegex = new RegExp(`\\b${escaped}\\b`, "i");
  const cats = await Category.find({
    $or: [{ name: wordRegex }, { subcategory: wordRegex }],
  })
    .select("_id")
    .lean();
  return cats.map((c) => c._id);
};

const buildSportProductMatch = (sportName, categoryIds = []) => {
  const escaped = escapeRegex(sportName);
  const exactRegex = new RegExp(`^${escaped}$`, "i");
  const wordRegex = new RegExp(`\\b${escaped}\\b`, "i");
  const orConditions = [
    { sport: exactRegex },
    { subcategory: wordRegex },
    { name: wordRegex },
  ];
  if (Array.isArray(categoryIds) && categoryIds.length > 0) {
    orConditions.push({ category: { $in: categoryIds } });
    orConditions.push({ categories: { $in: categoryIds } });
  }
  return {
    isActive: true,
    $or: orConditions,
  };
};

const resolveSportNameFromSlug = async (rawSlug) => {
  const sportDoc = await Sport.findOne({ slug: rawSlug, isActive: true })
    .populate("featuredCategories", "name slug image subcategory")
    .populate("featuredBundles")
    .lean();

  if (sportDoc) {
    return { sportDoc, sportName: sportDoc.name };
  }

  const distinctSports = await Product.distinct("sport", {
    isActive: true,
    sport: { $exists: true, $ne: "" },
  });
  const matchedSport = distinctSports.find((s) => slugifySport(s) === rawSlug);
  if (matchedSport) {
    return { sportDoc: null, sportName: String(matchedSport).trim() };
  }

  // Also check Category names (e.g., "Running", "Cycling", "Football")
  const categories = await Category.find({ isActive: true }).select("name").lean();
  const matchedCat = categories.find((c) => slugifySport(c.name) === rawSlug);
  if (matchedCat) {
    return { sportDoc: null, sportName: String(matchedCat.name).trim() };
  }

  // Fallback: convert slug to title case if matching products exist by name
  const fallbackName = rawSlug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
  if (fallbackName) {
    const wordRegex = new RegExp(`\\b${escapeRegex(fallbackName)}\\b`, "i");
    const count = await Product.countDocuments({ isActive: true, name: wordRegex });
    if (count > 0) {
      return { sportDoc: null, sportName: fallbackName };
    }
  }

  return { sportDoc: null, sportName: "" };
};

/**
 * GET /api/sports
 * Lists all active sport hubs merged with live product counts & product-derived sports.
 */
export const getSports = async (req, res) => {
  try {
    const [sportDocs, productSportAgg] = await Promise.all([
      Sport.find({ isActive: true })
        .sort({ displayOrder: 1, name: 1 })
        .lean(),
      Product.aggregate([
        { $match: { isActive: true, sport: { $exists: true, $ne: "" } } },
        {
          $group: {
            _id: { $trim: { input: "$sport" } },
            productCount: { $sum: 1 },
            sampleImage: { $first: { $arrayElemAt: ["$images", 0] } },
          },
        },
        { $sort: { productCount: -1, _id: 1 } },
      ]),
    ]);

    const aggBySlug = new Map();
    for (const row of productSportAgg) {
      const name = String(row._id || "").trim();
      if (!name) continue;
      const slug = slugifySport(name);
      const existing = aggBySlug.get(slug);
      if (existing) {
        existing.productCount += row.productCount;
        if (!existing.sampleImage && row.sampleImage) {
          existing.sampleImage = row.sampleImage;
        }
      } else {
        aggBySlug.set(slug, {
          name,
          slug,
          productCount: row.productCount,
          sampleImage: row.sampleImage || "",
        });
      }
    }

    const seenSlugs = new Set();
    const sports = [];

    for (const doc of sportDocs) {
      const slug = doc.slug || slugifySport(doc.name);
      seenSlugs.add(slug);
      const stats = aggBySlug.get(slug);
      sports.push({
        ...doc,
        slug,
        productCount: stats?.productCount || 0,
        heroImage: doc.heroImage || stats?.sampleImage || "",
        isCurated: true,
      });
    }

    for (const [slug, stats] of aggBySlug.entries()) {
      if (seenSlugs.has(slug)) continue;
      sports.push({
        _id: slug,
        name: stats.name,
        slug,
        tagline: `Explore gear & apparel for ${stats.name}`,
        description: "",
        heroImage: stats.sampleImage || "",
        bannerImage: "",
        accentColor: "#3643ba",
        productCount: stats.productCount,
        isActive: true,
        isCurated: false,
      });
    }

    res.json({ success: true, sports });
  } catch (error) {
    console.error("getSports error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch sports",
    });
  }
};

/**
 * GET /api/sports/:slug
 * Returns full sport landing page config, live facets, featured products, and bundles.
 */
export const getSportBySlug = async (req, res) => {
  try {
    const rawSlug = slugifySport(req.params.slug || "");
    if (!rawSlug) {
      return res.status(400).json({ success: false, message: "Invalid sport slug" });
    }

    const { sportDoc, sportName } = await resolveSportNameFromSlug(rawSlug);
    if (!sportName) {
      return res.status(404).json({
        success: false,
        message: "Sport landing page not found",
      });
    }

    const matchingCategoryIds = await getMatchingCategoryIdsForSport(sportName);
    const matchQuery = buildSportProductMatch(sportName, matchingCategoryIds);

    const [facetAgg, featuredProducts, matchingBundles] = await Promise.all([
      Product.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: null,
            productCount: { $sum: 1 },
            brands: { $addToSet: "$brand" },
            genders: { $addToSet: "$gender" },
            subcategories: { $addToSet: "$subcategory" },
            sizes: { $push: "$size" },
            colors: { $push: "$color" },
            minPrice: { $min: "$price" },
            maxPrice: { $max: "$price" },
            sampleImage: { $first: { $arrayElemAt: ["$images", 0] } },
          },
        },
      ]),
      Product.find(matchQuery)
        .sort({ averageRating: -1, reviewCount: -1, createdAt: -1 })
        .limit(8)
        .lean(),
      KitBundle.find({
        isActive: true,
        sport: { $regex: `^${escapeRegex(sportName)}$`, $options: "i" },
      })
        .limit(4)
        .lean()
        .catch(() => []),
    ]);

    const agg = facetAgg[0] || {};
    const flattenUnique = (nested = []) =>
      [...new Set(nested.flat().map((v) => String(v || "").trim()).filter(Boolean))];

    const sportPayload = sportDoc
      ? {
          ...sportDoc,
          heroImage: sportDoc.heroImage || agg.sampleImage || "",
          isCurated: true,
        }
      : {
          _id: rawSlug,
          name: sportName,
          slug: rawSlug,
          tagline: `Performance gear, apparel & essentials for ${sportName}`,
          description: `Discover top-rated ${sportName} equipment, clothing, and accessories engineered for every skill level.`,
          heroImage: agg.sampleImage || "",
          bannerImage: "",
          accentColor: "#3643ba",
          featuredCategories: [],
          featuredBundles: [],
          skillLevels: [
            { label: "Beginner", description: "Essential starter gear", filterTag: "" },
            { label: "Intermediate", description: "Regular training upgrades", filterTag: "" },
            { label: "Pro", description: "Competition-grade performance", filterTag: "" },
          ],
          buyingGuides: [],
          isActive: true,
          isCurated: false,
        };

    const bundles =
      Array.isArray(sportDoc?.featuredBundles) && sportDoc.featuredBundles.length > 0
        ? sportDoc.featuredBundles
        : matchingBundles;

    res.json({
      success: true,
      sport: sportPayload,
      productCount: agg.productCount || 0,
      facets: {
        brands: (agg.brands || []).filter(Boolean).sort(),
        genders: (agg.genders || []).filter(Boolean),
        subcategories: (agg.subcategories || []).filter(Boolean).sort(),
        sizes: flattenUnique(agg.sizes),
        colors: flattenUnique(agg.colors),
        priceRange: {
          min: Number(agg.minPrice || 0),
          max: Number(agg.maxPrice || 0),
        },
      },
      featuredProducts,
      bundles,
    });
  } catch (error) {
    console.error("getSportBySlug error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to load sport landing page",
    });
  }
};

/**
 * GET /api/sports/:slug/products
 * Returns filtered & sorted products matching the sport hub (sport field, categories, or product name).
 */
export const getSportProducts = async (req, res) => {
  try {
    const rawSlug = slugifySport(req.params.slug || "");
    if (!rawSlug) {
      return res.status(400).json({ success: false, message: "Invalid sport slug" });
    }

    const { sportName } = await resolveSportNameFromSlug(rawSlug);
    if (!sportName) {
      return res.status(404).json({ success: false, message: "Sport not found" });
    }

    const matchingCategoryIds = await getMatchingCategoryIdsForSport(sportName);
    const filter = buildSportProductMatch(sportName, matchingCategoryIds);

    const { gender, brand, subcategory, sort = "popular", order = "desc", page = 1, limit = 40 } = req.query;

    if (gender && gender !== "All") {
      filter.gender = new RegExp(`^${escapeRegex(String(gender).trim())}$`, "i");
    }
    if (brand && brand !== "All") {
      filter.brand = new RegExp(`^${escapeRegex(String(brand).trim())}$`, "i");
    }
    if (subcategory && subcategory !== "All") {
      filter.subcategory = new RegExp(`^${escapeRegex(String(subcategory).trim())}$`, "i");
    }

    const sortDir = order === "asc" ? 1 : -1;
    let sortSpec = { averageRating: -1, reviewCount: -1, createdAt: -1 };
    if (sort === "price") sortSpec = { price: sortDir };
    else if (sort === "averageRating") sortSpec = { averageRating: sortDir, reviewCount: -1 };
    else if (sort === "createdAt") sortSpec = { createdAt: sortDir };

    const safeLimit = Math.min(60, Math.max(1, Number(limit || 40)));
    const safePage = Math.max(1, Number(page || 1));

    const [products, total] = await Promise.all([
      Product.find(filter)
        .sort(sortSpec)
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean(),
      Product.countDocuments(filter),
    ]);

    res.json({
      success: true,
      products,
      total,
      page: safePage,
      pages: Math.ceil(total / safeLimit),
    });
  } catch (error) {
    console.error("getSportProducts error:", error);
    res.status(500).json({ success: false, message: "Failed to load sport products" });
  }
};

/**
 * GET /api/sports/admin/all
 */
export const getAdminSports = async (req, res) => {
  try {
    const [sports, productCounts] = await Promise.all([
      Sport.find().sort({ displayOrder: 1, name: 1 }).lean(),
      Product.aggregate([
        { $match: { sport: { $exists: true, $ne: "" } } },
        {
          $group: {
            _id: { $toLower: { $trim: { input: "$sport" } } },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const countMap = new Map(productCounts.map((r) => [r._id, r.count]));
    const enriched = sports.map((s) => ({
      ...s,
      productCount: countMap.get(String(s.name || "").trim().toLowerCase()) || 0,
    }));

    res.json({ success: true, sports: enriched });
  } catch (error) {
    console.error("getAdminSports error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch sports" });
  }
};

/**
 * POST /api/sports
 */
export const createSport = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    if (!name) {
      return res.status(400).json({ success: false, message: "Sport name is required" });
    }

    const slug = slugifySport(req.body.slug || name);
    const existing = await Sport.findOne({ slug });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `A sport landing page with slug "${slug}" already exists`,
      });
    }

    const heroFile = req.files?.heroImage?.[0];
    const bannerFile = req.files?.bannerImage?.[0];
    const heroImage = heroFile
      ? await getSingleImageUrl(heroFile, "sports")
      : String(req.body.heroImage || "").trim();
    const bannerImage = bannerFile
      ? await getSingleImageUrl(bannerFile, "sports")
      : String(req.body.bannerImage || "").trim();

    const sport = await Sport.create({
      name,
      slug,
      tagline: String(req.body.tagline || "").trim(),
      description: String(req.body.description || "").trim(),
      heroImage,
      bannerImage,
      accentColor: String(req.body.accentColor || "#3643ba").trim(),
      featuredCategories: normalizeIdArray(req.body.featuredCategories),
      featuredBundles: normalizeIdArray(req.body.featuredBundles),
      skillLevels: normalizeSkillLevels(req.body.skillLevels),
      buyingGuides: normalizeBuyingGuides(req.body.buyingGuides),
      isActive: req.body.isActive !== "false" && req.body.isActive !== false,
      displayOrder: Number(req.body.displayOrder || 0),
    });

    res.status(201).json({ success: true, sport });
  } catch (error) {
    console.error("createSport error:", error);
    res.status(500).json({ success: false, message: error.message || "Failed to create sport" });
  }
};

/**
 * PUT /api/sports/:id
 */
export const updateSport = async (req, res) => {
  try {
    const sport = await Sport.findById(req.params.id);
    if (!sport) {
      return res.status(404).json({ success: false, message: "Sport not found" });
    }

    if (req.body.name !== undefined) {
      sport.name = String(req.body.name || "").trim() || sport.name;
    }
    if (req.body.slug !== undefined) {
      const nextSlug = slugifySport(req.body.slug || sport.name);
      if (nextSlug && nextSlug !== sport.slug) {
        const conflict = await Sport.findOne({ slug: nextSlug, _id: { $ne: sport._id } });
        if (conflict) {
          return res.status(409).json({
            success: false,
            message: `Slug "${nextSlug}" is already in use`,
          });
        }
        sport.slug = nextSlug;
      }
    }
    if (req.body.tagline !== undefined) sport.tagline = String(req.body.tagline || "").trim();
    if (req.body.description !== undefined) sport.description = String(req.body.description || "").trim();
    if (req.body.accentColor !== undefined) sport.accentColor = String(req.body.accentColor || "#3643ba").trim();
    if (req.body.displayOrder !== undefined) sport.displayOrder = Number(req.body.displayOrder || 0);
    if (req.body.isActive !== undefined) {
      sport.isActive = req.body.isActive === true || req.body.isActive === "true";
    }
    if (req.body.featuredCategories !== undefined) {
      sport.featuredCategories = normalizeIdArray(req.body.featuredCategories);
    }
    if (req.body.featuredBundles !== undefined) {
      sport.featuredBundles = normalizeIdArray(req.body.featuredBundles);
    }
    if (req.body.skillLevels !== undefined) {
      sport.skillLevels = normalizeSkillLevels(req.body.skillLevels);
    }
    if (req.body.buyingGuides !== undefined) {
      sport.buyingGuides = normalizeBuyingGuides(req.body.buyingGuides);
    }

    const heroFile = req.files?.heroImage?.[0];
    const bannerFile = req.files?.bannerImage?.[0];
    if (heroFile) {
      sport.heroImage = await getSingleImageUrl(heroFile, "sports");
    } else if (req.body.heroImage !== undefined) {
      sport.heroImage = String(req.body.heroImage || "").trim();
    }

    if (bannerFile) {
      sport.bannerImage = await getSingleImageUrl(bannerFile, "sports");
    } else if (req.body.bannerImage !== undefined) {
      sport.bannerImage = String(req.body.bannerImage || "").trim();
    }

    await sport.save();
    res.json({ success: true, sport });
  } catch (error) {
    console.error("updateSport error:", error);
    res.status(500).json({ success: false, message: error.message || "Failed to update sport" });
  }
};

/**
 * DELETE /api/sports/:id
 */
export const deleteSport = async (req, res) => {
  try {
    const deleted = await Sport.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: "Sport not found" });
    }
    res.json({ success: true, message: "Sport deleted" });
  } catch (error) {
    console.error("deleteSport error:", error);
    res.status(500).json({ success: false, message: "Failed to delete sport" });
  }
};
