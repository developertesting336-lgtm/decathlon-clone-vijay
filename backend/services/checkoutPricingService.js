import Coupon from "../models/Coupon.js";
import CouponUsage from "../models/CouponUsage.js";
import User from "../models/User.js";
import {
  isUserEligibleForCoupon,
  calculateCartEligibleSubtotal,
} from "../controllers/couponController.js";
import { validateGiftCardForRedemption } from "./giftCardService.js";
import { resolveItemUnitPrice } from "../utils/pricingHelper.js";
import { validateAndPriceCustomization } from "../utils/customizationHelper.js";
import {
  evaluateBundlesForCart,
  findAndEvaluateBestBundle,
} from "../utils/bundlePricingHelper.js";

/**
 * Single source of truth for checkout totals used by both
 * Stripe PaymentIntent creation and Order creation.
 */
export const calculateCheckoutTotals = async ({
  userId,
  cartItems = [],
  deliveryOption = "standard",
  couponCode = "",
  couponCodes = null,
  giftCardCode = "",
  giftCardPin = "",
  skipGiftCardPinCheck = false,
  useWallet = false,
  bundlesOverride = null,
}) => {
  const orderItems = [];
  let subtotal = 0;

  for (const item of cartItems) {
    const product = item.product;

    if (!product) {
      const err = new Error("Product not found");
      err.statusCode = 404;
      throw err;
    }

    if (!product.isActive) {
      const err = new Error(`${product.name} is currently unavailable`);
      err.statusCode = 400;
      throw err;
    }

    if (item.quantity > product.stock) {
      const err = new Error(
        `${product.name} has only ${product.stock} items available`,
      );
      err.statusCode = 400;
      throw err;
    }

    const { customization, customizationKey } = validateAndPriceCustomization(
      product,
      item.customization,
    );
    const normalizedItem = {
      ...(typeof item.toObject === "function" ? item.toObject() : item),
      customization,
      customizationKey,
    };

    const finalPrice = resolveItemUnitPrice(product, normalizedItem);
    subtotal += finalPrice * item.quantity;

    orderItems.push({
      product: product._id,
      name: product.name,
      image: product.images?.[0] || "",
      price: finalPrice,
      quantity: item.quantity,
      size: item.size || "",
      color: item.color || "",
      customization,
      customizationKey,
    });
  }

  subtotal = Math.round(subtotal * 100) / 100;

  let deliveryCharge = 0;
  if (deliveryOption === "standard") {
    deliveryCharge = subtotal >= 999 ? 0 : 49;
  } else if (deliveryOption === "pickup") {
    deliveryCharge = 0;
  } else {
    const err = new Error("Invalid delivery option");
    err.statusCode = 400;
    throw err;
  }

  if (Array.isArray(couponCodes) && couponCodes.length > 1) {
    const err = new Error("Only one coupon can be applied to an order");
    err.statusCode = 400;
    throw err;
  }
  if (typeof couponCode === "string" && couponCode.includes(",")) {
    const err = new Error("Only one coupon can be applied to an order");
    err.statusCode = 400;
    throw err;
  }

  let verifiedCouponDiscount = 0;
  let normalizedCouponCode = "";
  let matchedCoupon = null;

  if (couponCode && typeof couponCode === "string" && couponCode.trim()) {
    normalizedCouponCode = couponCode.trim().toUpperCase();
    matchedCoupon = await Coupon.findOne({ code: normalizedCouponCode });

    if (!matchedCoupon) {
      const err = new Error("Invalid coupon code");
      err.statusCode = 400;
      throw err;
    }

    if (!matchedCoupon.isActive) {
      const err = new Error("Coupon is inactive");
      err.statusCode = 400;
      throw err;
    }

    if (new Date(matchedCoupon.expiryDate) < new Date()) {
      const err = new Error("Coupon has expired");
      err.statusCode = 400;
      throw err;
    }

    const usageLimit = Number(matchedCoupon.usageLimit) || 0;
    const usedCount = Number(matchedCoupon.usedCount) || 0;
    if (usageLimit > 0 && usedCount >= usageLimit) {
      const err = new Error("Coupon usage limit reached");
      err.statusCode = 400;
      throw err;
    }

    const eligibilityCheck = await isUserEligibleForCoupon({
      coupon: matchedCoupon,
      userId,
      cartItems,
    });

    if (!eligibilityCheck.eligible) {
      const err = new Error(
        eligibilityCheck.reason || "You are not eligible to use this coupon",
      );
      err.statusCode = 400;
      throw err;
    }

    if (userId) {
      const perUserLimit = Number(matchedCoupon.perUserLimit) || 1;
      const userUsageCount = await CouponUsage.countDocuments({
        couponId: matchedCoupon._id,
        userId,
      });

      if (userUsageCount >= perUserLimit) {
        const err = new Error(
          "You have already used this coupon the maximum number of times",
        );
        err.statusCode = 400;
        throw err;
      }
    }

    const { eligibleSubtotal, hasEligibleItems } =
      await calculateCartEligibleSubtotal({
        coupon: matchedCoupon,
        cartItems,
        fallbackCartTotal: subtotal,
      });

    if (
      (matchedCoupon.distributionType === "category_based" ||
        matchedCoupon.distributionType === "product_based") &&
      (!hasEligibleItems || eligibleSubtotal <= 0)
    ) {
      const err = new Error("You are not eligible to use this coupon");
      err.statusCode = 400;
      throw err;
    }

    const minOrderValue = Number(matchedCoupon.minimumOrderValue) || 0;
    const comparisonSubtotal =
      matchedCoupon.distributionType === "category_based" ||
      matchedCoupon.distributionType === "product_based"
        ? eligibleSubtotal
        : subtotal;

    if (comparisonSubtotal < minOrderValue) {
      const err = new Error("Minimum order value not reached");
      err.statusCode = 400;
      throw err;
    }

    const baseSubtotal = comparisonSubtotal;

    if (matchedCoupon.discountType === "flat") {
      verifiedCouponDiscount = Number(matchedCoupon.discountValue);
    } else if (matchedCoupon.discountType === "percentage") {
      verifiedCouponDiscount =
        (baseSubtotal * Number(matchedCoupon.discountValue)) / 100;
      const maxDiscount = Number(matchedCoupon.maximumDiscount);
      if (
        matchedCoupon.maximumDiscount !== null &&
        matchedCoupon.maximumDiscount !== undefined &&
        !isNaN(maxDiscount) &&
        maxDiscount > 0 &&
        verifiedCouponDiscount > maxDiscount
      ) {
        verifiedCouponDiscount = maxDiscount;
      }
    }

    if (verifiedCouponDiscount > baseSubtotal) {
      verifiedCouponDiscount = baseSubtotal;
    }
    if (verifiedCouponDiscount > subtotal) {
      verifiedCouponDiscount = subtotal;
    }

    verifiedCouponDiscount = Math.round(verifiedCouponDiscount * 100) / 100;
  }

  const bundleResult = Array.isArray(bundlesOverride)
    ? evaluateBundlesForCart(cartItems, bundlesOverride)
    : await findAndEvaluateBestBundle(cartItems);
  const bundleDiscount = Math.min(
    subtotal,
    Math.max(0, Number(bundleResult?.bundleDiscount || 0)),
  );
  const appliedBundle = bundleResult?.appliedBundle || null;

  const discount = verifiedCouponDiscount;
  const payableBeforeGiftCard = Math.max(
    0,
    Math.round((subtotal - discount - bundleDiscount + deliveryCharge) * 100) / 100,
  );

  let giftCardDiscount = 0;
  let appliedGiftCard = null;
  if (giftCardCode && typeof giftCardCode === "string" && giftCardCode.trim()) {
    const gcResult = await validateGiftCardForRedemption({
      code: giftCardCode,
      pin: giftCardPin,
      payableBeforeGiftCard,
      skipPinCheck: skipGiftCardPinCheck,
    });
    appliedGiftCard = gcResult.giftCard;
    giftCardDiscount = gcResult.applicableAmount;
  }

  const payableAfterGiftCard = Math.max(
    0,
    Math.round((payableBeforeGiftCard - giftCardDiscount) * 100) / 100,
  );

  let walletAmountUsed = 0;
  if (useWallet && payableAfterGiftCard > 0 && userId) {
    const buyerDoc = await User.findById(userId).select("walletBalance").lean();
    const availWallet = Math.max(0, Number(buyerDoc?.walletBalance || 0));
    walletAmountUsed =
      Math.round(Math.min(availWallet, payableAfterGiftCard) * 100) / 100;
  }

  const totalAmount = Math.max(
    0,
    Math.round((payableAfterGiftCard - walletAmountUsed) * 100) / 100,
  );

  return {
    orderItems,
    subtotal,
    deliveryCharge,
    discount,
    bundleDiscount,
    appliedBundle,
    verifiedCouponDiscount,
    normalizedCouponCode,
    matchedCoupon,
    giftCardDiscount,
    appliedGiftCard,
    walletAmountUsed,
    totalAmount,
  };
};
