import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import Order from "../models/Order.js";
import Otp from "../models/Otp.js";
import Product from "../models/Product.js";
import Category from "../models/Category.js";
import Sport, { slugifySport } from "../models/Sport.js";
import Challenge, { slugifyChallenge } from "../models/Challenge.js";
import ChallengeParticipation from "../models/ChallengeParticipation.js";
import { computeChallengeStatus } from "../controllers/challengeController.js";
import Review from "../models/Review.js";
import { isRequestAdmin } from "../middleware/authMiddleware.js";
import { generateCardNumberForUser } from "../controllers/userController.js";
import { resolveSupportIssueType, createSupportRequest } from "../services/aiSupportService.js";
import {
  checkVerifiedPurchase,
  moderateReview,
  bulkModerateReviews,
  replyToReview,
} from "../controllers/reviewController.js";
import { bulkUpdateProducts } from "../controllers/productController.js";
import { bulkUpdateCategories } from "../controllers/categoryController.js";
import {
  ROLE_PRESETS,
  isStaffRole,
  sanitizePermissions,
  resolveEffectivePermissions,
  hasPermission,
} from "../config/permissions.js";
import { requirePermission } from "../middleware/adminMiddleware.js";
import User from "../models/User.js";
import AuditLog from "../models/AuditLog.js";
import AdminSession from "../models/AdminSession.js";
import {
  generateBase32Secret,
  generateTotpAt,
  verifyTotpToken,
  generateBackupCodes,
  hashBackupCode,
} from "../utils/totpHelper.js";
import { extractClientIp } from "../utils/auditLogger.js";
import { parseDeviceLabel } from "../utils/sessionHelper.js";

test("Order model accepts COD, CARD, UPI, NETBANKING, and PAYLATER payment methods", () => {
  const validMethods = ["COD", "CARD", "UPI", "NETBANKING", "PAYLATER"];
  for (const method of validMethods) {
    const order = new Order({
      user: "650000000000000000000001",
      orderItems: [
        {
          product: "650000000000000000000002",
          name: "Test Shoe",
          price: 999,
          quantity: 1,
        },
      ],
      shippingAddress: {
        firstName: "Test",
        lastName: "User",
        houseBuilding: "10",
        streetLocality: "MG Road",
        cityState: "Bengaluru, Karnataka",
        pincode: "560001",
        mobile: "9999999999",
      },
      subtotal: 999,
      totalAmount: 999,
      paymentMethod: method,
    });
    const err = order.validateSync();
    assert.equal(err, undefined, `Expected ${method} to pass Order validation`);
  }
});

test("Order model rejects unsupported paymentMethod", () => {
  const order = new Order({
    user: "650000000000000000000001",
    orderItems: [],
    shippingAddress: {
      firstName: "Test",
      lastName: "User",
      houseBuilding: "10",
      streetLocality: "MG Road",
      cityState: "Bengaluru, Karnataka",
      pincode: "560001",
      mobile: "9999999999",
    },
    subtotal: 0,
    totalAmount: 0,
    paymentMethod: "CRYPTO_UNVERIFIED",
  });
  const err = order.validateSync();
  assert.ok(err?.errors?.paymentMethod, "Expected validation error for invalid paymentMethod");
});

test("Otp schema initializes attempts to 0", () => {
  const otp = new Otp({
    email: "user@example.com",
    otp: "123456",
    expiresAt: new Date(Date.now() + 60000),
  });
  assert.equal(otp.attempts, 0);
});

test("generateCardNumberForUser generates uniform 13-digit Decathlon card numbers", () => {
  const c1 = generateCardNumberForUser({ _id: "650000000000000000000001", email: "vk7184192@gmail.com" });
  const c2 = generateCardNumberForUser({ _id: "650000000000000000000001", email: "other@example.com" });
  assert.match(c1, /^2 \d{6} \d{6}$/);
  assert.equal(c1, c2, "Same user ID should derive deterministic card number regardless of email");
});

test("resolveSupportIssueType maps explicit types and category hints accurately", () => {
  assert.equal(resolveSupportIssueType("DELIVERY", "Orders"), "delivery");
  assert.equal(resolveSupportIssueType("", "Payments & UPI", "650000000000000000000001"), "payment");
  assert.equal(resolveSupportIssueType("", "Returns & Refunds"), "return");
  assert.equal(resolveSupportIssueType("", "Unknown Topic"), "other");
});

test("isRequestAdmin only accepts verified admin JWTs", () => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "unit-test-secret";
  try {
    const adminToken = jwt.sign({ id: "u1", role: "admin" }, process.env.JWT_SECRET);
    const customerToken = jwt.sign({ id: "u2", role: "customer" }, process.env.JWT_SECRET);
    const badToken = jwt.sign({ id: "u3", role: "admin" }, "wrong-secret");

    assert.equal(isRequestAdmin({ headers: {} }), false);
    assert.equal(isRequestAdmin({ headers: { authorization: `Bearer ${customerToken}` } }), false);
    assert.equal(isRequestAdmin({ headers: { authorization: `Bearer ${badToken}` } }), false);
    assert.equal(isRequestAdmin({ headers: { authorization: `Bearer ${adminToken}` } }), true);
  } finally {
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
  }
});

test("createSupportRequest rejects unauthenticated or invalid orderId attachments", async () => {
  const invalidRes = await createSupportRequest("650000000000000000000001", {
    subject: "Order issue",
    message: "Help",
    orderId: "not-an-object-id",
  });
  assert.equal(invalidRes.success, false);
  assert.equal(invalidRes.statusCode, 400);

  const guestOrderRes = await createSupportRequest(null, {
    subject: "Order issue",
    message: "Help",
    guestEmail: "guest@example.com",
    orderId: "650000000000000000000099",
  });
  assert.equal(guestOrderRes.success, false);
  assert.equal(guestOrderRes.statusCode, 401);
});

test("Review model supports up to 5 photos and verified purchase metadata", () => {
  const validReview = new Review({
    product: "650000000000000000000002",
    user: "650000000000000000000001",
    rating: 5,
    comment: "Great trail shoes!",
    isVerifiedPurchase: true,
    verifiedOrder: "650000000000000000000003",
    images: [
      "https://example.com/1.jpg",
      "https://example.com/2.jpg",
      "https://example.com/3.jpg",
      "https://example.com/4.jpg",
      "https://example.com/5.jpg",
    ],
  });
  assert.equal(validReview.validateSync(), undefined);

  const tooManyPhotos = new Review({
    product: "650000000000000000000002",
    user: "650000000000000000000001",
    rating: 4,
    comment: "Too many photos",
    images: ["1", "2", "3", "4", "5", "6"],
  });
  const err = tooManyPhotos.validateSync();
  assert.ok(err?.errors?.images, "Expected validation error when exceeding 5 photos");
});

test("checkVerifiedPurchase requires delivered non-failed order", async () => {
  const missingResult = await checkVerifiedPurchase(null, "650000000000000000000002");
  assert.deepEqual(missingResult, { isVerifiedPurchase: false, verifiedOrder: null });

  const originalFindOne = Order.findOne;
  let capturedQuery = null;
  Order.findOne = (query) => {
    capturedQuery = query;
    return {
      sort: () => ({
        select: () => ({
          lean: async () => ({ _id: "650000000000000000000077" }),
        }),
      }),
    };
  };

  try {
    const res = await checkVerifiedPurchase(
      "650000000000000000000001",
      "650000000000000000000002"
    );
    assert.equal(capturedQuery.orderStatus, "delivered");
    assert.deepEqual(capturedQuery.paymentStatus, { $ne: "failed" });
    assert.equal(res.isVerifiedPurchase, true);
    assert.equal(res.verifiedOrder, "650000000000000000000077");
  } finally {
    Order.findOne = originalFindOne;
  }
});

test("Review moderationStatus defaults to approved and rejects invalid statuses", async () => {
  const review = new Review({
    product: "650000000000000000000002",
    user: "650000000000000000000001",
    rating: 5,
    comment: "Solid quality",
  });
  assert.equal(review.moderationStatus, "approved");
  assert.equal(review.validateSync(), undefined);

  review.moderationStatus = "invalid_status";
  const err = review.validateSync();
  assert.ok(err?.errors?.moderationStatus, "Expected validation error for invalid moderationStatus");

  let statusCode = null;
  let body = null;
  const mockRes = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };
  await moderateReview(
    { params: { reviewId: "650000000000000000000010" }, body: { status: "bogus" } },
    mockRes
  );
  assert.equal(statusCode, 400);
  assert.equal(body.success, false);
});

test("bulkModerateReviews and replyToReview reject invalid inputs", async () => {
  let statusCode = null;
  let body = null;
  const mockRes = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };

  await bulkModerateReviews({ body: { reviewIds: [], action: "approve" } }, mockRes);
  assert.equal(statusCode, 400);
  assert.equal(body.success, false);

  await bulkModerateReviews(
    { body: { reviewIds: ["650000000000000000000010"], action: "invalid" } },
    mockRes
  );
  assert.equal(statusCode, 400);
  assert.equal(body.success, false);

  await replyToReview(
    { params: { reviewId: "not-valid-id" }, body: { message: "Thanks!" } },
    mockRes
  );
  assert.equal(statusCode, 400);
  assert.equal(body.success, false);
});

test("bulkUpdateProducts validates productIds, action, stock, and category", async () => {
  let statusCode = null;
  let body = null;
  const mockRes = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };

  await bulkUpdateProducts({ body: { productIds: [], action: "activate" } }, mockRes);
  assert.equal(statusCode, 400);

  await bulkUpdateProducts(
    { body: { productIds: ["650000000000000000000010"], action: "stock", value: -5 } },
    mockRes
  );
  assert.equal(statusCode, 400);

  await bulkUpdateProducts(
    { body: { productIds: ["650000000000000000000010"], action: "category", value: "bad-id" } },
    mockRes
  );
  assert.equal(statusCode, 400);

  await bulkUpdateProducts(
    { body: { productIds: ["650000000000000000000010"], action: "unknown" } },
    mockRes
  );
  assert.equal(statusCode, 400);
});

test("Product model supports variants matrix and active/draft/archived status", () => {
  const product = new Product({
    name: "Kalenji Run Shoe",
    description: "<p>Breathable running shoe</p>",
    price: 1999,
    discountPercent: 20,
    discountPrice: 1599.2,
    status: "draft",
    isActive: false,
    variants: [
      { color: "Black", size: "7", price: 1599.2, stock: 10, sku: "KRS-BLK-7" },
      { color: "Blue", size: "8", price: 1599.2, stock: 5, sku: "KRS-BLU-8" },
    ],
  });
  assert.equal(product.validateSync(), undefined);
  assert.equal(product.variants.length, 2);

  product.status = "invalid_status";
  const err = product.validateSync();
  assert.ok(err?.errors?.status, "Expected validation error for unsupported product status");
});

test("Product model validates view360 subdocument defaults and bounds", () => {
  const validProduct = new Product({
    name: "360 Helmet",
    description: "Cycling helmet with 360 viewer",
    price: 2999,
    stock: 15,
    view360: {
      enabled: true,
      frames: ["f1.webp", "f2.webp", "f3.webp", "f4.webp", "f5.webp", "f6.webp"],
      defaultFrame: 0,
      autoRotate: true,
      spinSpeedMs: 80,
    },
  });
  assert.equal(validProduct.validateSync(), undefined);
  assert.equal(validProduct.view360.enabled, true);
  assert.equal(validProduct.view360.frames.length, 6);

  const badSpeedProduct = new Product({
    name: "360 Helmet Bad Speed",
    description: "Invalid spin speed",
    price: 2999,
    stock: 15,
    view360: { spinSpeedMs: 5 },
  });
  const err = badSpeedProduct.validateSync();
  assert.ok(err?.errors["view360.spinSpeedMs"], "Expected validation error when spinSpeedMs < 20");
});

test("Category model supports slug, parentCategory, subcategories and bulkUpdateCategories validates inputs", async () => {
  const cat = new Category({
    name: "Running Shoes",
    slug: "running-shoes",
    parentCategory: "650000000000000000000010",
    subcategories: ["Road Running", "Trail Running"],
  });
  assert.equal(cat.validateSync(), undefined);
  assert.equal(cat.slug, "running-shoes");
  assert.equal(cat.subcategories.length, 2);

  let statusCode = null;
  const mockRes = {
    status(code) {
      statusCode = code;
      return this;
    },
    json() {
      return this;
    },
  };

  await bulkUpdateCategories({ body: { categoryIds: [], action: "activate" } }, mockRes);
  assert.equal(statusCode, 400);

  await bulkUpdateCategories(
    { body: { categoryIds: ["650000000000000000000010"], action: "invalid" } },
    mockRes
  );
  assert.equal(statusCode, 400);
});

test("Sport model auto-generates slug and validates buyingGuides & skillLevels", async () => {
  assert.equal(slugifySport("Hiking & Trekking"), "hiking-and-trekking");

  const sport = new Sport({
    name: "Hiking & Trekking",
    tagline: "Trail-ready footwear, packs & shelters",
    skillLevels: [
      { label: "Beginner", description: "Day hikes", filterTag: "day-hike" },
    ],
    buyingGuides: [
      {
        title: "Choosing Trail Shoes",
        summary: "Match sole grip to terrain.",
        tips: ["Size up half a size for descents"],
      },
    ],
  });
  await sport.validate();
  assert.equal(sport.slug, "hiking-and-trekking");
  assert.equal(sport.isActive, true);
  assert.equal(sport.buyingGuides[0].tips.length, 1);
});

test("Challenge and ChallengeParticipation validate slug, status computation, and logs", async () => {
  assert.equal(slugifyChallenge("30-Day 50K Run Challenge"), "30-day-50k-run-challenge");

  const now = new Date("2026-06-15T12:00:00Z");
  const challenge = new Challenge({
    title: "30-Day 50K Run Challenge",
    sport: "Running",
    metricType: "distance_km",
    targetValue: 50,
    startDate: new Date("2026-06-01T00:00:00Z"),
    endDate: new Date("2026-06-30T23:59:59Z"),
    rewardPoints: 250,
    badgeName: "50K Finisher",
  });
  await challenge.validate();
  assert.equal(challenge.slug, "30-day-50k-run-challenge");
  assert.equal(computeChallengeStatus(challenge, now), "active");
  assert.equal(computeChallengeStatus(challenge, new Date("2026-05-01T00:00:00Z")), "upcoming");
  assert.equal(computeChallengeStatus(challenge, new Date("2026-07-05T00:00:00Z")), "completed");

  const part = new ChallengeParticipation({
    challengeId: challenge._id,
    userId: "650000000000000000000099",
    progressValue: 12.5,
    logs: [{ value: 12.5, note: "Morning run" }],
  });
  await part.validate();
  assert.equal(part.logs.length, 1);
});

test("RBAC permissions resolve role presets, custom overrides, and admin bypass", () => {
  assert.equal(isStaffRole("admin"), true);
  assert.equal(isStaffRole("manager"), true);
  assert.equal(isStaffRole("support"), true);
  assert.equal(isStaffRole("fulfillment"), true);
  assert.equal(isStaffRole("finance"), true);
  assert.equal(isStaffRole("user"), false);

  assert.equal(hasPermission({ role: "admin" }, "users", "manageRoles"), true);
  assert.equal(hasPermission({ role: "user" }, "products", "view"), false);

  const supportUser = { role: "support" };
  assert.equal(hasPermission(supportUser, "support", "reply"), true);
  assert.equal(hasPermission(supportUser, "products", "delete"), false);

  const sanitized = sanitizePermissions({
    products: ["create", "invalidAction", "create"],
    unknownModule: ["view"],
  });
  assert.deepEqual(sanitized, { products: ["create"] });

  const overriddenSupport = {
    role: "support",
    permissions: { products: ["view", "edit"] },
  };
  const effective = resolveEffectivePermissions(overriddenSupport);
  assert.deepEqual(effective.products, ["view", "edit"]);
  assert.equal(hasPermission(overriddenSupport, "products", "edit"), true);
  assert.equal(ROLE_PRESETS.finance.orders.includes("view"), true);
});

test("requirePermission middleware enforces 401, 403, and next() on authorized requests", () => {
  const middleware = requirePermission("products", "delete");
  const createRes = () => {
    const res = { statusCode: 200, body: null };
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
    res.json = (payload) => {
      res.body = payload;
      return res;
    };
    return res;
  };

  // Unauthenticated -> 401
  const res401 = createRes();
  let nextCalled = false;
  middleware({}, res401, () => {
    nextCalled = true;
  });
  assert.equal(res401.statusCode, 401);
  assert.equal(nextCalled, false);

  // Non-staff / unauthorized staff -> 403
  const res403 = createRes();
  middleware({ user: { role: "finance" } }, res403, () => {
    nextCalled = true;
  });
  assert.equal(res403.statusCode, 403);
  assert.equal(nextCalled, false);

  // Authorized role -> next()
  const res200 = createRes();
  middleware({ user: { role: "manager" } }, res200, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});

test("Sensitive refund permission is restricted to admin, manager, and finance roles", () => {
  assert.equal(hasPermission({ role: "admin" }, "orders", "refund"), true);
  assert.equal(hasPermission({ role: "manager" }, "orders", "refund"), true);
  assert.equal(hasPermission({ role: "finance" }, "orders", "refund"), true);
  assert.equal(hasPermission({ role: "support" }, "orders", "refund"), false);
  assert.equal(hasPermission({ role: "fulfillment" }, "orders", "refund"), false);
  assert.equal(hasPermission({ role: "admin" }, "auditLogs", "view"), true);
  assert.equal(hasPermission({ role: "admin" }, "sessions", "revoke"), true);
});

test("Invited staff User validates without password while active staff requires password", () => {
  const invitedStaff = new User({
    name: "Invited Member",
    email: "invite@decathlon.com",
    role: "support",
    accountStatus: "invited",
  });
  assert.equal(invitedStaff.validateSync(), undefined);

  const activeStaffNoPass = new User({
    name: "Active Member",
    email: "active@decathlon.com",
    role: "support",
    accountStatus: "active",
  });
  assert.ok(activeStaffNoPass.validateSync());
});

test("TOTP 2FA generates valid 6-digit codes and backup codes", () => {
  const secret = generateBase32Secret(20);
  assert.ok(secret.length >= 32);

  const code = generateTotpAt(secret, Date.now());
  assert.match(code, /^\d{6}$/);
  assert.equal(verifyTotpToken(secret, code), true);
  assert.equal(verifyTotpToken(secret, "000000") && code !== "000000", false);

  const { plain, hashed } = generateBackupCodes(4);
  assert.equal(plain.length, 4);
  assert.equal(hashed.length, 4);
  assert.equal(hashBackupCode(plain[0]), hashed[0]);
});

test("AuditLog, AdminSession, IP extraction, and device label parsing work cleanly", () => {
  assert.equal(
    extractClientIp({ headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" } }),
    "203.0.113.5"
  );
  assert.equal(extractClientIp({ ip: "::ffff:127.0.0.1" }), "127.0.0.1");
  assert.equal(
    parseDeviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/122.0.0.0"),
    "Chrome on Windows"
  );

  const logDoc = new AuditLog({
    action: "ORDER_REFUNDED",
    module: "orders",
    ipAddress: "203.0.113.5",
  });
  assert.equal(logDoc.validateSync(), undefined);

  const sessionDoc = new AdminSession({
    user: "650000000000000000000001",
    tokenId: "test-jti-123",
    expiresAt: new Date(Date.now() + 60000),
  });
  assert.equal(sessionDoc.validateSync(), undefined);
});

test("User model initializes walletBalance and loyaltyPoints to 0 and rejects negative values", () => {
  const validUser = new User({ name: "Athlete One", email: "athlete@example.com" });
  assert.equal(validUser.walletBalance, 0);
  assert.equal(validUser.loyaltyPoints, 0);
  assert.equal(validUser.lifetimeLoyaltyPoints, 0);
  assert.equal(validUser.loyaltyTier, "Bronze");
  assert.equal(validUser.validateSync(), undefined);

  validUser.lifetimeLoyaltyPoints = 2200;
  assert.equal(validUser.recalculateLoyaltyTier(), "Gold");

  const negativeWalletUser = new User({
    name: "Negative Wallet",
    walletBalance: -10,
  });
  assert.ok(negativeWalletUser.validateSync());

  const negativePointsUser = new User({
    name: "Negative Points",
    loyaltyPoints: -5,
  });
  assert.ok(negativePointsUser.validateSync());
});

test("resolveItemUnitPrice applies variant-level pricing with base price fallback", async () => {
  const { resolveItemUnitPrice } = await import("../utils/pricingHelper.js");
  const product = {
    price: 1999,
    discountPrice: 1599,
    variants: [
      { color: "Black", size: "7", price: 1499, stock: 10 },
      { color: "Blue", size: "8", price: 1799, stock: 5 },
      { color: "", size: "9", price: 0, stock: 3 },
    ],
  };

  assert.equal(resolveItemUnitPrice(product, { color: "black", size: "7" }), 1499);
  assert.equal(resolveItemUnitPrice(product, { color: "Blue", size: "8" }), 1799);
  assert.equal(resolveItemUnitPrice(product, { color: "", size: "9" }), 1599);
  assert.equal(resolveItemUnitPrice(product, { color: "Red", size: "10" }), 1599);
});

test("calculateCheckoutTotals computes consistent variant pricing, delivery fee, and rejects stacked coupons", async () => {
  const { calculateCheckoutTotals } = await import("../services/checkoutPricingService.js");
  const cartItems = [
    {
      quantity: 1,
      size: "8",
      color: "Blue",
      product: {
        _id: "650000000000000000000099",
        name: "Test Shoe",
        isActive: true,
        stock: 10,
        price: 900,
        discountPrice: 800,
        variants: [{ color: "Blue", size: "8", price: 750, stock: 5 }],
      },
    },
  ];

  const standardResult = await calculateCheckoutTotals({
    userId: null,
    cartItems,
    deliveryOption: "standard",
  });
  assert.equal(standardResult.subtotal, 750);
  assert.equal(standardResult.deliveryCharge, 49);
  assert.equal(standardResult.totalAmount, 799);

  const pickupResult = await calculateCheckoutTotals({
    userId: null,
    cartItems,
    deliveryOption: "pickup",
  });
  assert.equal(pickupResult.deliveryCharge, 0);
  assert.equal(pickupResult.totalAmount, 750);

  await assert.rejects(
    () =>
      calculateCheckoutTotals({
        userId: null,
        cartItems,
        couponCode: "A,B",
      }),
    /Only one coupon/i,
  );
});

test("validateAndPriceCustomization validates inputs and computes server-side fees", async () => {
  const { validateAndPriceCustomization } = await import("../utils/customizationHelper.js");

  const customizableJersey = {
    customizationConfig: {
      isCustomizable: true,
      customizationFee: 499,
      maxNameLength: 10,
      minNumber: 1,
      maxNumber: 99,
      availablePatches: [{ name: "PL Badge", price: 199 }],
    },
  };

  // Valid customization with tampered client extraFee (ignored)
  const valid = validateAndPriceCustomization(customizableJersey, {
    isCustomized: true,
    playerName: "saka",
    playerNumber: "7",
    patch: "pl badge",
    extraFee: 0,
  });
  assert.equal(valid.customization.isCustomized, true);
  assert.equal(valid.customization.playerName, "SAKA");
  assert.equal(valid.customization.playerNumber, "7");
  assert.equal(valid.customization.patch, "PL Badge");
  assert.equal(valid.customization.extraFee, 698);
  assert.equal(valid.customizationKey, "SAKA|7|PL BADGE");

  // Non-customizable product rejects customization
  assert.throws(
    () =>
      validateAndPriceCustomization(
        { customizationConfig: { isCustomizable: false } },
        { isCustomized: true, playerName: "MESSI", playerNumber: "10" },
      ),
    /does not support jersey customization/i,
  );

  // Oversized name rejects
  assert.throws(
    () =>
      validateAndPriceCustomization(customizableJersey, {
        isCustomized: true,
        playerName: "ABCDEFGHIJK",
      }),
    /at most 10 characters/i,
  );

  // Out-of-range number rejects
  assert.throws(
    () =>
      validateAndPriceCustomization(customizableJersey, {
        isCustomized: true,
        playerNumber: "100",
      }),
    /between 1 and 99/i,
  );

  // Unknown patch rejects
  assert.throws(
    () =>
      validateAndPriceCustomization(customizableJersey, {
        isCustomized: true,
        patch: "Fake Patch",
      }),
    /not available/i,
  );
});

test("calculateCheckoutTotals includes server-computed customization fee in order items and subtotal", async () => {
  const { calculateCheckoutTotals } = await import("../services/checkoutPricingService.js");
  const cartItems = [
    {
      quantity: 2,
      size: "L",
      customization: {
        isCustomized: true,
        playerName: "kohli",
        playerNumber: "18",
        patch: "IPL Champion",
        extraFee: 1, // tampered client fee should be overridden to 499 + 150 = 649
      },
      product: {
        _id: "650000000000000000000098",
        name: "RCB Jersey 2026",
        isActive: true,
        stock: 10,
        price: 1999,
        discountPrice: 0,
        customizationConfig: {
          isCustomizable: true,
          customizationFee: 499,
          maxNameLength: 12,
          minNumber: 1,
          maxNumber: 99,
          availablePatches: [{ name: "IPL Champion", price: 150 }],
        },
      },
    },
  ];

  const result = await calculateCheckoutTotals({
    userId: null,
    cartItems,
    deliveryOption: "standard",
  });

  // Unit price: 1999 + 649 = 2648; x2 = 5296 (>= 999 so free delivery)
  assert.equal(result.orderItems[0].price, 2648);
  assert.equal(result.orderItems[0].customization.extraFee, 649);
  assert.equal(result.orderItems[0].customization.playerName, "KOHLI");
  assert.equal(result.orderItems[0].customizationKey, "KOHLI|18|IPL CHAMPION");
  assert.equal(result.subtotal, 5296);
  assert.equal(result.deliveryCharge, 0);
  assert.equal(result.totalAmount, 5296);
});

test("evaluateBundlesForCart applies best qualifying bundle and rejects partial or expired bundles", async () => {
  const { evaluateBundlesForCart } = await import("../utils/bundlePricingHelper.js");

  const prodA = { _id: "650000000000000000000101", name: "Jersey", price: 2000, discountPrice: 0 };
  const prodB = { _id: "650000000000000000000102", name: "Shorts", price: 1000, discountPrice: 0 };
  const prodC = { _id: "650000000000000000000103", name: "Socks", price: 500, discountPrice: 0 };

  const activeBundle = {
    _id: "650000000000000000000201",
    title: "Matchday Kit",
    isActive: true,
    discountType: "percentage",
    discountValue: 10,
    minItemsForDiscount: 2,
    items: [
      { product: prodA._id, isRequired: true, defaultQuantity: 1 },
      { product: prodB._id, isRequired: true, defaultQuantity: 1 },
      { product: prodC._id, isRequired: false, defaultQuantity: 1 },
    ],
  };

  const expiredBundle = {
    _id: "650000000000000000000202",
    title: "Expired Kit",
    isActive: true,
    validUntil: new Date("2020-01-01"),
    discountType: "flat",
    discountValue: 1000,
    minItemsForDiscount: 2,
    items: [
      { product: prodA._id, isRequired: true, defaultQuantity: 1 },
      { product: prodB._id, isRequired: true, defaultQuantity: 1 },
    ],
  };

  // Full 2-item required match -> 10% of 3000 = 300
  const fullRes = evaluateBundlesForCart(
    [
      { product: prodA, quantity: 1 },
      { product: prodB, quantity: 1 },
    ],
    [activeBundle, expiredBundle],
  );
  assert.equal(fullRes.bundleDiscount, 300);
  assert.equal(fullRes.appliedBundle.title, "Matchday Kit");

  // Missing required item (prodB) -> 0 discount
  const partialRes = evaluateBundlesForCart(
    [
      { product: prodA, quantity: 1 },
      { product: prodC, quantity: 1 },
    ],
    [activeBundle],
  );
  assert.equal(partialRes.bundleDiscount, 0);
  assert.equal(partialRes.appliedBundle, null);
});

test("calculateCheckoutTotals deducts qualifying bundleDiscount from totalAmount", async () => {
  const { calculateCheckoutTotals } = await import("../services/checkoutPricingService.js");

  const prodA = {
    _id: "650000000000000000000101",
    name: "Jersey",
    isActive: true,
    stock: 10,
    price: 2000,
    discountPrice: 0,
  };
  const prodB = {
    _id: "650000000000000000000102",
    name: "Shorts",
    isActive: true,
    stock: 10,
    price: 1000,
    discountPrice: 0,
  };

  const result = await calculateCheckoutTotals({
    userId: null,
    cartItems: [
      { product: prodA, quantity: 1, size: "L" },
      { product: prodB, quantity: 1, size: "L" },
    ],
    deliveryOption: "standard",
    bundlesOverride: [
      {
        _id: "650000000000000000000201",
        title: "Matchday Kit",
        isActive: true,
        discountType: "flat",
        discountValue: 450,
        minItemsForDiscount: 2,
        items: [
          { product: prodA._id, isRequired: true, defaultQuantity: 1 },
          { product: prodB._id, isRequired: true, defaultQuantity: 1 },
        ],
      },
    ],
  });

  assert.equal(result.subtotal, 3000);
  assert.equal(result.bundleDiscount, 450);
  assert.equal(result.appliedBundle.title, "Matchday Kit");
  assert.equal(result.totalAmount, 2550);
});

test("validateReferralSignupEligibility blocks self-referral and disabled program", async () => {
  const { validateReferralSignupEligibility, generateReferralCodeCandidate } =
    await import("../services/referralService.js");

  const code = generateReferralCodeCandidate("Vijay");
  assert.match(code, /^DCL-[A-Z0-9]+$/);

  const settings = { isEnabled: true };
  const referrer = { _id: "u1", email: "a@test.com", phone: "9999999999" };

  // Self-referral by ID
  assert.equal(
    validateReferralSignupEligibility({
      referrer,
      referee: { _id: "u1", email: "b@test.com", phone: "8888888888" },
      settings,
    }).ok,
    false,
  );

  // Self-referral by email
  assert.equal(
    validateReferralSignupEligibility({
      referrer,
      referee: { _id: "u2", email: "A@test.com", phone: "8888888888" },
      settings,
    }).ok,
    false,
  );

  // Disabled program
  assert.equal(
    validateReferralSignupEligibility({
      referrer,
      referee: { _id: "u2", email: "b@test.com", phone: "8888888888" },
      settings: { isEnabled: false },
    }).ok,
    false,
  );

  // Valid referral
  assert.equal(
    validateReferralSignupEligibility({
      referrer,
      referee: { _id: "u2", email: "b@test.com", phone: "8888888888" },
      settings,
    }).ok,
    true,
  );
});

test("evaluateReferralOrderQualification enforces minOrderAmount, trigger status, and non-cancelled state", async () => {
  const { evaluateReferralOrderQualification } = await import(
    "../services/referralService.js"
  );

  const settings = {
    isEnabled: true,
    minQualifyingOrderAmount: 999,
    rewardTriggerStatus: "delivered",
  };
  const pendingRef = { status: "pending" };

  // Delivered and >= 999 -> qualifies
  assert.equal(
    evaluateReferralOrderQualification({
      referral: pendingRef,
      order: { orderStatus: "delivered", paymentStatus: "paid", totalAmount: 1200 },
      settings,
    }),
    true,
  );

  // Below minOrderAmount -> rejected
  assert.equal(
    evaluateReferralOrderQualification({
      referral: pendingRef,
      order: { orderStatus: "delivered", paymentStatus: "paid", totalAmount: 500 },
      settings,
    }),
    false,
  );

  // Confirmed only when trigger is delivered -> rejected
  assert.equal(
    evaluateReferralOrderQualification({
      referral: pendingRef,
      order: { orderStatus: "confirmed", paymentStatus: "pending", totalAmount: 1200 },
      settings,
    }),
    false,
  );

  // Already rewarded -> rejected (idempotency)
  assert.equal(
    evaluateReferralOrderQualification({
      referral: { status: "rewarded" },
      order: { orderStatus: "delivered", paymentStatus: "paid", totalAmount: 1200 },
      settings,
    }),
    false,
  );
});
