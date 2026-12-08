import KitBundle from "../models/KitBundle.js";
import { resolveItemUnitPrice } from "./pricingHelper.js";

/**
 * Pure evaluator for KitBundle discounts against a list of cart items.
 * Picks the single best non-overlapping bundle discount that qualifies.
 */
export const evaluateBundlesForCart = (
  cartItems = [],
  bundles = [],
  now = new Date(),
) => {
  if (!Array.isArray(cartItems) || cartItems.length === 0 || !Array.isArray(bundles) || bundles.length === 0) {
    return {
      bundleDiscount: 0,
      appliedBundle: null,
      matchedProductIds: [],
    };
  }

  // Group cart items by productId
  const cartByProductId = new Map();
  for (const item of cartItems) {
    const pId = String(item?.product?._id || item?.product || "").trim();
    if (!pId || !item?.product) continue;
    if (!cartByProductId.has(pId)) {
      cartByProductId.set(pId, []);
    }
    cartByProductId.get(pId).push(item);
  }

  let bestResult = {
    bundleDiscount: 0,
    appliedBundle: null,
    matchedProductIds: [],
  };

  for (const bundle of bundles) {
    if (!bundle || bundle.isActive === false) continue;
    if (bundle.validFrom && new Date(bundle.validFrom) > now) continue;
    if (bundle.validUntil && new Date(bundle.validUntil) < now) continue;

    const bundleItems = Array.isArray(bundle.items) ? bundle.items : [];
    if (bundleItems.length < 2) continue;

    let allRequiredPresent = true;
    const matchedEntries = [];

    for (const bItem of bundleItems) {
      const bProdId = String(bItem?.product?._id || bItem?.product || "").trim();
      const neededQty = Math.max(1, Number(bItem?.defaultQuantity || 1));
      const matchingCartRows = cartByProductId.get(bProdId) || [];
      const totalCartQty = matchingCartRows.reduce(
        (sum, r) => sum + Math.max(1, Number(r?.quantity || 1)),
        0,
      );

      if (totalCartQty >= neededQty) {
        matchedEntries.push({
          productId: bProdId,
          neededQty,
          cartRows: matchingCartRows,
        });
      } else if (bItem?.isRequired !== false) {
        allRequiredPresent = false;
        break;
      }
    }

    if (!allRequiredPresent) continue;

    const minRequired = Math.max(2, Number(bundle.minItemsForDiscount || 2));
    if (matchedEntries.length < minRequired) continue;

    // Compute matched subtotal (using up to neededQty per matched product)
    let matchedSubtotal = 0;
    for (const entry of matchedEntries) {
      let remaining = entry.neededQty;
      for (const row of entry.cartRows) {
        if (remaining <= 0) break;
        const rowQty = Math.max(1, Number(row?.quantity || 1));
        const takeQty = Math.min(remaining, rowQty);
        const unitPrice = resolveItemUnitPrice(row.product, row);
        matchedSubtotal += unitPrice * takeQty;
        remaining -= takeQty;
      }
    }

    matchedSubtotal = Math.round(matchedSubtotal * 100) / 100;
    if (matchedSubtotal <= 0) continue;

    let discount = 0;
    if (bundle.discountType === "flat") {
      discount = Math.min(matchedSubtotal, Math.max(0, Number(bundle.discountValue || 0)));
    } else {
      const pct = Math.min(80, Math.max(0, Number(bundle.discountValue || 0)));
      discount = (matchedSubtotal * pct) / 100;
    }

    discount = Math.round(discount * 100) / 100;

    if (discount > bestResult.bundleDiscount) {
      bestResult = {
        bundleDiscount: discount,
        appliedBundle: {
          bundleId: bundle._id || null,
          title: bundle.title || "Kit Bundle",
          bundleDiscount: discount,
        },
        matchedProductIds: matchedEntries.map((e) => e.productId),
      };
    }
  }

  return bestResult;
};

/**
 * Fetches candidate active KitBundles from MongoDB and evaluates the best discount.
 */
export const findAndEvaluateBestBundle = async (cartItems = []) => {
  const productIds = [
    ...new Set(
      (cartItems || [])
        .map((item) => String(item?.product?._id || item?.product || "").trim())
        .filter(Boolean),
    ),
  ];

  if (productIds.length < 2) {
    return {
      bundleDiscount: 0,
      appliedBundle: null,
      matchedProductIds: [],
    };
  }

  const now = new Date();
  const candidateBundles = await KitBundle.find({
    isActive: true,
    "items.product": { $in: productIds },
    $and: [
      { $or: [{ validFrom: null }, { validFrom: { $lte: now } }] },
      { $or: [{ validUntil: null }, { validUntil: { $gte: now } }] },
    ],
  }).lean();

  return evaluateBundlesForCart(cartItems, candidateBundles, now);
};
