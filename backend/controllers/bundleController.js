import mongoose from "mongoose";
import KitBundle from "../models/KitBundle.js";
import { isRequestAdmin } from "../middleware/authMiddleware.js";

const BUNDLE_PRODUCT_SELECT =
  "name price discountPrice images size color stock variants brand league team kitType merchType customizationConfig isActive";

const buildActiveWindowFilter = (now = new Date()) => ({
  isActive: true,
  $and: [
    { $or: [{ validFrom: null }, { validFrom: { $lte: now } }] },
    { $or: [{ validUntil: null }, { validUntil: { $gte: now } }] },
  ],
});

export const getBundles = async (req, res) => {
  try {
    const { sport, league, team, productId, admin } = req.query;
    const isAdmin = admin === "true" && isRequestAdmin(req);

    const filter = isAdmin ? {} : buildActiveWindowFilter();

    if (sport && String(sport).trim()) {
      filter.sport = { $regex: `^${String(sport).trim()}$`, $options: "i" };
    }
    if (league && String(league).trim()) {
      filter.league = { $regex: `^${String(league).trim()}$`, $options: "i" };
    }
    if (team && String(team).trim()) {
      filter.team = { $regex: `^${String(team).trim()}$`, $options: "i" };
    }
    if (productId && mongoose.Types.ObjectId.isValid(productId)) {
      filter.$or = [
        { anchorProducts: productId },
        { "items.product": productId },
      ];
    }

    const bundles = await KitBundle.find(filter)
      .populate("items.product", BUNDLE_PRODUCT_SELECT)
      .populate("anchorProducts", "name images price discountPrice")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      bundles,
    });
  } catch (error) {
    console.error("Get Bundles Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch kit bundles",
    });
  }
};

export const getBundlesForProduct = async (req, res) => {
  try {
    const { productId } = req.params;
    if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(200).json({ success: true, bundles: [] });
    }

    const filter = {
      ...buildActiveWindowFilter(),
      $or: [{ anchorProducts: productId }, { "items.product": productId }],
    };

    const bundles = await KitBundle.find(filter)
      .populate("items.product", BUNDLE_PRODUCT_SELECT)
      .sort({ createdAt: -1 })
      .lean();

    // Filter out bundles where any required product was deleted or deactivated
    const validBundles = bundles.filter((b) => {
      const items = Array.isArray(b.items) ? b.items : [];
      if (items.length < 2) return false;
      return items.every((it) => {
        if (!it.product) return false;
        if (it.isRequired !== false && it.product.isActive === false) return false;
        return true;
      });
    });

    return res.status(200).json({
      success: true,
      bundles: validBundles,
    });
  } catch (error) {
    console.error("Get Bundles For Product Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch product bundles",
    });
  }
};

export const createBundle = async (req, res) => {
  try {
    const {
      title,
      slug,
      description,
      sport,
      league,
      team,
      bannerImage,
      anchorProducts,
      items,
      discountType,
      discountValue,
      minItemsForDiscount,
      isActive,
      validFrom,
      validUntil,
    } = req.body;

    const bundle = await KitBundle.create({
      title,
      slug,
      description,
      sport,
      league,
      team,
      bannerImage,
      anchorProducts: Array.isArray(anchorProducts) ? anchorProducts : [],
      items: Array.isArray(items) ? items : [],
      discountType: discountType || "percentage",
      discountValue: Number(discountValue || 0),
      minItemsForDiscount: Math.max(2, Number(minItemsForDiscount || 2)),
      isActive: isActive !== undefined ? Boolean(isActive) : true,
      validFrom: validFrom || null,
      validUntil: validUntil || null,
    });

    const populated = await KitBundle.findById(bundle._id)
      .populate("items.product", BUNDLE_PRODUCT_SELECT)
      .populate("anchorProducts", "name images price discountPrice");

    return res.status(201).json({
      success: true,
      message: "Kit bundle created successfully",
      bundle: populated,
    });
  } catch (error) {
    console.error("Create Bundle Error:", error);
    return res.status(error.name === "ValidationError" ? 400 : 500).json({
      success: false,
      message: error.message || "Failed to create kit bundle",
    });
  }
};

export const updateBundle = async (req, res) => {
  try {
    const { id } = req.params;
    const bundle = await KitBundle.findById(id);
    if (!bundle) {
      return res.status(404).json({
        success: false,
        message: "Kit bundle not found",
      });
    }

    const updatableFields = [
      "title",
      "slug",
      "description",
      "sport",
      "league",
      "team",
      "bannerImage",
      "anchorProducts",
      "items",
      "discountType",
      "discountValue",
      "minItemsForDiscount",
      "isActive",
      "validFrom",
      "validUntil",
    ];

    for (const field of updatableFields) {
      if (req.body[field] !== undefined) {
        bundle[field] = req.body[field];
      }
    }

    await bundle.save();

    const populated = await KitBundle.findById(bundle._id)
      .populate("items.product", BUNDLE_PRODUCT_SELECT)
      .populate("anchorProducts", "name images price discountPrice");

    return res.status(200).json({
      success: true,
      message: "Kit bundle updated successfully",
      bundle: populated,
    });
  } catch (error) {
    console.error("Update Bundle Error:", error);
    return res.status(error.name === "ValidationError" ? 400 : 500).json({
      success: false,
      message: error.message || "Failed to update kit bundle",
    });
  }
};

export const deleteBundle = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await KitBundle.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Kit bundle not found",
      });
    }
    return res.status(200).json({
      success: true,
      message: "Kit bundle deleted successfully",
    });
  } catch (error) {
    console.error("Delete Bundle Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to delete kit bundle",
    });
  }
};
