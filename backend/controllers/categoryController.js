import mongoose from "mongoose";
import Category from "../models/Category.js";
import Product from "../models/Product.js";

import { emitHomepageUpdate, emitCategoryUpdate } from "../socket/socketManager.js";

import { getSingleImageUrl } from "../utils/uploadToCloudinary.js";
import { invalidateNamespaces } from "../utils/cache.js";



/*
========================================
CATEGORIES CACHE
========================================
*/

let cachedCategoriesData = null;
let cacheExpiry = 0;
const CACHE_TTL_MS = 60 * 1000; // 60 seconds

const clearCategoriesCache = () => {
  cachedCategoriesData = null;
  cacheExpiry = 0;
  invalidateNamespaces("categories", "products").catch(() => {});
};

const slugifyCategory = (text = "") =>
  String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const parseSubcategoriesArray = (raw) => {
  if (!raw) return [];
  let arr = raw;
  if (typeof raw === "string") {
    try {
      arr = JSON.parse(raw);
    } catch {
      arr = raw.split(/[,;\n]+/);
    }
  }
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const result = [];
  for (const item of arr) {
    const trimmed = String(item || "").trim();
    if (trimmed && !seen.has(trimmed.toLowerCase())) {
      seen.add(trimmed.toLowerCase());
      result.push(trimmed);
    }
  }
  return result;
};

/*
========================================
GET ALL CATEGORIES
========================================
*/

const getCategories = async (req, res) => {
  try {
    const now = Date.now();
    if (cachedCategoriesData && now < cacheExpiry) {
      return res.status(200).json({
        categories: cachedCategoriesData,
      });
    }

    const [categories, productCounts] = await Promise.all([
      Category.find()
        .populate("parentCategory", "name slug")
        .sort({ sortOrder: 1, createdAt: 1 })
        .lean(),
      Product.aggregate([
        {
          $facet: {
            bySingle: [
              { $match: { category: { $ne: null } } },
              { $group: { _id: "$category", count: { $sum: 1 } } },
            ],
            byArray: [
              { $unwind: "$categories" },
              { $group: { _id: "$categories", count: { $sum: 1 } } },
            ],
          },
        },
      ]),
    ]);

    const countMap = new Map();
    if (productCounts && productCounts[0]) {
      const { bySingle = [], byArray = [] } = productCounts[0];
      bySingle.forEach((item) => {
        if (item._id) countMap.set(item._id.toString(), item.count);
      });
      byArray.forEach((item) => {
        if (item._id) {
          const key = item._id.toString();
          const current = countMap.get(key) || 0;
          countMap.set(key, Math.max(current, item.count));
        }
      });
    }

    const categoriesWithCount = categories.map((category) => ({
      ...category,
      slug: category.slug || slugifyCategory(category.name),
      productsCount: countMap.get(category._id.toString()) || 0,
    }));

    cachedCategoriesData = categoriesWithCount;
    cacheExpiry = now + CACHE_TTL_MS;

    return res.status(200).json({
      categories: categoriesWithCount,
    });
  } catch (error) {
    console.error("Get Categories Error:", error);

    return res.status(500).json({
      message: error.message,
    });
  }
};

/*
========================================
GET CATEGORY BY ID
========================================
*/

const getCategoryById = async (req, res) => {
  try {
    const { id } = req.params;

    let category = null;
    if (mongoose.Types.ObjectId.isValid(id) && /^[0-9a-fA-F]{24}$/.test(id)) {
      category = await Category.findById(id);
    } else {
      const cleanName = String(id).replace(/-/g, " ").trim();
      category = await Category.findOne({
        name: { $regex: `^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
      });
    }

    if (!category) {
      return res.status(404).json({
        message: "Category not found",
      });
    }

    const productsCount = await Product.countDocuments({
      category: category._id,
    });

    return res.status(200).json({
      category: {
        ...category.toObject(),
        productsCount,
      },
    });
  } catch (error) {
    console.error("Get Category Error:", error);

    return res.status(500).json({
      message: error.message,
    });
  }
};

/*
========================================
CREATE CATEGORY
========================================
*/

const createCategory = async (req, res) => {
  try {
    const { name, slug, parentCategory, subcategory, subcategories, tags, isActive } =
      req.body;

    /*
    VALIDATION
    */

    if (!name?.trim()) {
      return res.status(400).json({
        message: "Category name is required",
      });
    }

    const trimmedName = name.trim();
    const resolvedSlug = slugifyCategory(slug || trimmedName);
    const resolvedParent =
      parentCategory && mongoose.Types.ObjectId.isValid(parentCategory)
        ? parentCategory
        : null;
    const resolvedSubcategories = parseSubcategoriesArray(subcategories);
    const resolvedTags = parseSubcategoriesArray(tags !== undefined ? tags : subcategory);
    const resolvedSubcategoryStr = resolvedTags.join(", ");

    /*
    GET LAST ORDER
    */

    const lastCategory = await Category.findOne().sort({
      sortOrder: -1,
    });

    const sortOrder = lastCategory ? lastCategory.sortOrder + 1 : 1;

    /*
    UPLOAD IMAGE
    */

    const imageUrl = await getSingleImageUrl(req.file, "categories");

    /*
    CREATE
    */

    const category = await Category.create({
      name: trimmedName,
      slug: resolvedSlug,
      parentCategory: resolvedParent,
      subcategory: resolvedSubcategoryStr,
      subcategories: resolvedSubcategories,
      tags: resolvedTags,
      isActive:
        isActive === undefined
          ? true
          : isActive === true || isActive === "true",
      image: imageUrl,
      sortOrder,
    });

    /*
    REALTIME UPDATE
    */

    emitCategoryUpdate("category_created", category);

    emitHomepageUpdate("category_created", {
      categoryId: category._id,
      category,
    });

    /*
    RESPONSE
    */

    clearCategoriesCache();

    return res.status(201).json({
      message: "Category created successfully",
      category,
    });
  } catch (error) {
    console.error("Create Category Error:", error);

    return res.status(500).json({
      message: error.message,
    });
  }
};

/*
========================================
UPDATE CATEGORY
========================================
*/

const updateCategory = async (req, res) => {
  try {
    const { id } = req.params;

    /*
    FIND CATEGORY
    */

    const category = await Category.findById(id);

    if (!category) {
      return res.status(404).json({
        message: "Category not found",
      });
    }

    const {
      name,
      slug,
      parentCategory,
      subcategory,
      subcategories,
      tags,
      isActive,
      existingImage,
    } = req.body;

    /*
    UPDATE NAME & SLUG
    */

    if (name !== undefined && name.trim()) {
      category.name = name.trim();
      if (slug === undefined && !category.slug) {
        category.slug = slugifyCategory(name.trim());
      }
    }

    if (slug !== undefined) {
      category.slug = slugifyCategory(slug || category.name);
    }

    if (parentCategory !== undefined) {
      if (
        parentCategory &&
        mongoose.Types.ObjectId.isValid(parentCategory) &&
        String(parentCategory) !== String(category._id)
      ) {
        category.parentCategory = parentCategory;
      } else {
        category.parentCategory = null;
      }
    }

    /*
    UPDATE SUBCATEGORY & CHILD SUBCATEGORIES & TAGS
    */

    if (tags !== undefined) {
      const parsedTags = parseSubcategoriesArray(tags);
      category.tags = parsedTags;
      category.subcategory = parsedTags.join(", ");
    } else if (subcategory !== undefined) {
      const parsedTags = parseSubcategoriesArray(subcategory);
      category.tags = parsedTags;
      category.subcategory = parsedTags.join(", ");
    }

    if (subcategories !== undefined) {
      category.subcategories = parseSubcategoriesArray(subcategories);
    }

    /*
    UPDATE ACTIVE STATUS
    */

    if (isActive !== undefined) {
      category.isActive = isActive === true || isActive === "true";
    }

    /*
    UPDATE IMAGE
    */

    if (req.file) {
      category.image = await getSingleImageUrl(req.file, "categories");
    } else if (existingImage !== undefined) {
      category.image = existingImage;
    }

    /*
    SAVE
    */

    await category.save();

    /*
    REALTIME UPDATE
    */

    emitCategoryUpdate("category_updated", category);

    emitHomepageUpdate("category_updated", {
      categoryId: category._id,
      category,
    });

    /*
    RESPONSE
    */

    clearCategoriesCache();

    return res.status(200).json({
      message: "Category updated successfully",
      category,
    });
  } catch (error) {
    console.error("Update Category Error:", error);

    return res.status(500).json({
      message: error.message,
    });
  }
};

/*
========================================
DELETE CATEGORY
========================================
*/

const deleteCategory = async (req, res) => {
  try {
    const { id } = req.params;

    const category = await Category.findById(id);

    if (!category) {
      return res.status(404).json({
        message: "Category not found",
      });
    }

    /*
    CHECK PRODUCTS
    */

    const productsCount = await Product.countDocuments({
      $or: [{ category: id }, { categories: id }],
    });

    if (productsCount > 0) {
      return res.status(400).json({
        message: "Cannot delete category with products",
      });
    }

    /*
    DELETE
    */

    await Category.findByIdAndDelete(id);

    /*
    REALTIME UPDATE
    */

    emitCategoryUpdate("category_deleted", { categoryId: id });

    emitHomepageUpdate("category_deleted", {
      categoryId: id,
    });

    /*
    RESPONSE
    */

    clearCategoriesCache();

    return res.status(200).json({
      message: "Category deleted successfully",
    });
  } catch (error) {
    console.error("Delete Category Error:", error);

    return res.status(500).json({
      message: error.message,
    });
  }
};

/*
========================================
REORDER CATEGORY
========================================
*/

const reorderCategory = async (req, res) => {
  try {
    const { categoryId, direction, orderedIds } = req.body || {};

    if (Array.isArray(orderedIds) && orderedIds.length > 0) {
      const validIds = orderedIds.filter((id) =>
        mongoose.Types.ObjectId.isValid(id)
      );
      if (validIds.length === 0) {
        return res.status(400).json({
          message: "Valid category IDs are required for reordering",
        });
      }

      await Promise.all(
        validIds.map((catId, index) =>
          Category.findByIdAndUpdate(catId, { sortOrder: index + 1 })
        )
      );

      clearCategoriesCache();
      emitCategoryUpdate("category_reordered", { orderedIds: validIds });
      emitHomepageUpdate("category_reordered", { orderedIds: validIds });

      const updatedCategories = await Category.find()
        .populate("parentCategory", "name slug")
        .sort({ sortOrder: 1, createdAt: 1 });

      return res.status(200).json({
        message: "Category order updated successfully",
        categories: updatedCategories,
      });
    }

    /*
    VALIDATION
    */

    if (!categoryId || !["up", "down"].includes(direction)) {
      return res.status(400).json({
        message: "Category ID and valid direction are required",
      });
    }

    /*
    GET CATEGORIES
    */

    const categories = await Category.find().sort({
      sortOrder: 1,
      createdAt: 1,
    });

    /*
    CURRENT INDEX
    */

    const currentIndex = categories.findIndex(
      (category) => category._id.toString() === categoryId,
    );

    if (currentIndex === -1) {
      return res.status(404).json({
        message: "Category not found",
      });
    }

    /*
    TARGET INDEX
    */

    const targetIndex =
      direction === "up" ? currentIndex - 1 : currentIndex + 1;

    /*
    BOUNDARY
    */

    if (targetIndex < 0 || targetIndex >= categories.length) {
      return res.status(400).json({
        message:
          direction === "up"
            ? "Category is already at the top"
            : "Category is already at the bottom",
      });
    }

    /*
    NORMALIZE ORDER
    */

    categories.forEach((category, index) => {
      category.sortOrder = index + 1;
    });

    /*
    SWAP
    */

    const currentCategory = categories[currentIndex];

    const targetCategory = categories[targetIndex];

    const currentOrder = currentCategory.sortOrder;

    currentCategory.sortOrder = targetCategory.sortOrder;

    targetCategory.sortOrder = currentOrder;

    /*
    SAVE
    */

    await Promise.all(categories.map((category) => category.save()));

    /*
    REALTIME UPDATE
    */

    emitCategoryUpdate("category_reordered", {
      categoryId,
      direction,
    });

    emitHomepageUpdate("category_reordered", {
      categoryId,
      direction,
    });

    /*
    GET UPDATED DATA
    */

    const updatedCategories = await Category.find().sort({
      sortOrder: 1,
      createdAt: 1,
    });

    /*
    RESPONSE
    */

    clearCategoriesCache();

    return res.status(200).json({
      message: "Category order updated successfully",

      categories: updatedCategories,
    });
  } catch (error) {
    console.error("Reorder Category Error:", error);

    return res.status(500).json({
      message: error.message,
    });
  }
};

/*
========================================
BULK UPDATE / DELETE CATEGORIES (ADMIN)
========================================
*/

const bulkUpdateCategories = async (req, res) => {
  try {
    const { categoryIds, action } = req.body || {};

    if (!Array.isArray(categoryIds) || categoryIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please select at least one category",
      });
    }

    const validIds = categoryIds.filter((id) =>
      mongoose.Types.ObjectId.isValid(id)
    );
    if (validIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid category IDs provided",
      });
    }

    let count = 0;
    if (action === "delete") {
      const result = await Category.deleteMany({ _id: { $in: validIds } });
      count = result.deletedCount || 0;
    } else if (action === "activate") {
      const result = await Category.updateMany(
        { _id: { $in: validIds } },
        { $set: { isActive: true } }
      );
      count = result.modifiedCount ?? result.matchedCount ?? 0;
    } else if (action === "deactivate" || action === "hide") {
      const result = await Category.updateMany(
        { _id: { $in: validIds } },
        { $set: { isActive: false } }
      );
      count = result.modifiedCount ?? result.matchedCount ?? 0;
    } else {
      return res.status(400).json({
        success: false,
        message: "Unsupported bulk action",
      });
    }

    clearCategoriesCache();
    emitCategoryUpdate("categories_updated", { action, count });
    emitHomepageUpdate("categories_updated", { action, count });

    return res.status(200).json({
      success: true,
      message:
        action === "delete"
          ? `${count} category(ies) deleted`
          : `${count} category(ies) updated`,
      count,
    });
  } catch (error) {
    console.error("Bulk Update Categories Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to perform bulk category action",
    });
  }
};

/*
========================================
EXPORT
========================================
*/

export {
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
  reorderCategory,
  bulkUpdateCategories,
  clearCategoriesCache,
};
