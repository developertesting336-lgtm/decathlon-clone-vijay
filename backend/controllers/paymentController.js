import Stripe from "stripe";
import mongoose from "mongoose";
import dotenv from "dotenv";
import Order from "../models/Order.js";
import User from "../models/User.js";
import Cart from "../models/cart.js";
import Coupon from "../models/Coupon.js";
import {
  emitOrderUpdate,
  emitPaymentStatusToUser,
} from "../socket/socketManager.js";
import { validateGiftCardForRedemption } from "../services/giftCardService.js";
import { sendNotification } from "../services/notificationService.js";
import { createOrderFromStripePaymentIntent } from "./orderController.js";
import { calculateCheckoutTotals } from "../services/checkoutPricingService.js";

dotenv.config();

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "dummy_stripe_key");

const normalizeOnlinePaymentMethod = (method) => {
  const upper = String(method || "").trim().toUpperCase();
  return ["UPI", "CARD", "NETBANKING", "PAYLATER"].includes(upper)
    ? upper
    : "CARD";
};

/*
  CREATE PAYMENT INTENT
*/
const createPaymentIntent = async (req, res) => {
  try {
    const {
      orderId,
      paymentMethod = "CARD",
      deliveryOption = "standard",
      couponCode,
      giftCardCode,
      giftCardPin,
      useWallet = false,
    } = req.body;

    let totalAmount = 0;
    let order = null;

    if (orderId) {
      order = await Order.findOne({
        _id: orderId,
        user: req.user.id,
      });

      if (!order) {
        return res.status(404).json({
          message: "Order not found",
        });
      }

      if (order.paymentStatus === "paid") {
        return res.status(400).json({
          message: "Order is already paid",
        });
      }

      if (order.orderStatus === "cancelled") {
        return res.status(400).json({
          message: "Cancelled order cannot be paid",
        });
      }

      totalAmount = Number(order.totalAmount);
    } else {
      const cart = await Cart.findOne({
        user: req.user.id,
      }).populate("items.product");

      if (!cart || cart.items.length === 0) {
        return res.status(400).json({
          message: "Cart is empty",
        });
      }

      try {
        const totals = await calculateCheckoutTotals({
          userId: req.user.id,
          cartItems: cart.items,
          deliveryOption,
          couponCode,
          couponCodes: req.body.couponCodes,
          giftCardCode,
          giftCardPin,
          useWallet,
        });
        totalAmount = totals.totalAmount;
      } catch (calcErr) {
        return res.status(calcErr.statusCode || 400).json({
          message: calcErr.message || "Failed to calculate checkout total",
        });
      }
    }

    if (totalAmount === 0) {
      return res.status(200).json({
        message: "Order total is fully covered by Wallet / Gift Card",
        coveredByWalletOrGiftCard: true,
        totalAmount: 0,
      });
    }

    if (!Number.isFinite(totalAmount) || totalAmount < 0) {
      return res.status(400).json({
        message: "Invalid order amount",
      });
    }

    const amount = Math.round(totalAmount * 100);

    /*
      Reuse existing PaymentIntent if valid and open on existing order
    */
    if (order && order.stripePaymentIntentId) {
      try {
        const existingIntent = await stripe.paymentIntents.retrieve(
          order.stripePaymentIntentId,
        );

        if (
          existingIntent.status !== "succeeded" &&
          existingIntent.status !== "canceled" &&
          existingIntent.amount === amount &&
          existingIntent.currency === "inr"
        ) {
          order.paymentMethod = normalizeOnlinePaymentMethod(paymentMethod);
          await order.save();

          return res.status(200).json({
            message: "Payment intent already exists",
            clientSecret: existingIntent.client_secret,
            paymentIntentId: existingIntent.id,
          });
        }
      } catch (error) {
        console.error("Existing PaymentIntent Error:", error.message);
        order.stripePaymentIntentId = "";
        await order.save();
      }
    }

    const paymentIntentParams = {
      amount,
      currency: "inr",
      automatic_payment_methods: {
        enabled: true,
      },
      metadata: {
        orderId: order ? order._id.toString() : "",
        userId: req.user.id.toString(),
        paymentMethod: normalizeOnlinePaymentMethod(paymentMethod),
        addressId: order
          ? order.shippingAddress?._id?.toString() || ""
          : String(req.body.addressId || ""),
        deliveryOption: String(deliveryOption || "standard"),
        couponCode: String(couponCode || ""),
        giftCardCode: String(giftCardCode || ""),
        useWallet: String(Boolean(useWallet)),
      },
    };

    const paymentIntent = await stripe.paymentIntents.create(paymentIntentParams);

    if (order) {
      order.stripePaymentIntentId = paymentIntent.id;
      order.paymentMethod = normalizeOnlinePaymentMethod(paymentMethod);
      await order.save();
    }

    return res.status(200).json({
      message: "Payment intent created",
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
    });
  } catch (error) {
    console.error("Create Payment Intent Error:", error);

    return res.status(500).json({
      message: error.message || "Failed to create payment intent",
    });
  }
};

/*
  VERIFY PAYMENT
*/
const verifyPayment = async (req, res) => {
  try {
    const { paymentIntentId, orderId } = req.body;

    if (!paymentIntentId) {
      return res.status(400).json({
        message: "Payment Intent ID is required",
      });
    }

    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

    if (paymentIntent.status !== "succeeded") {
      return res.status(400).json({
        message: "Payment has not succeeded",
        paymentStatus: "failed",
      });
    }

    if (
      !orderId ||
      orderId === "null" ||
      orderId === "undefined" ||
      !mongoose.Types.ObjectId.isValid(orderId)
    ) {
      return res.status(200).json({
        message: "Payment verified successfully",
        paymentStatus: "paid",
        paymentIntentId: paymentIntent.id,
      });
    }

    const order = await Order.findOne({
      _id: orderId,
      user: req.user.id,
    });

    if (!order) {
      return res.status(404).json({
        message: "Order not found",
      });
    }

    /*
      Check PaymentIntent belongs
      to this order
    */
    if (paymentIntent.metadata?.orderId !== order._id.toString()) {
      return res.status(400).json({
        message: "Payment does not belong to this order",
      });
    }

    /*
      Check PaymentIntent belongs
      to this user
    */
    if (paymentIntent.metadata?.userId !== req.user.id.toString()) {
      return res.status(400).json({
        message: "Payment does not belong to this user",
      });
    }

    /*
      Check amount
    */
    const expectedAmount = Math.round(Number(order.totalAmount) * 100);

    if (paymentIntent.amount !== expectedAmount) {
      return res.status(400).json({
        message: "Payment amount does not match order amount",
      });
    }

    /*
      Check currency
    */
    if (paymentIntent.currency !== "inr") {
      return res.status(400).json({
        message: "Payment currency does not match",
      });
    }

    /*
      Check stored PaymentIntent
    */
    if (
      order.stripePaymentIntentId &&
      order.stripePaymentIntentId !== paymentIntent.id
    ) {
      return res.status(400).json({
        message: "Payment Intent does not match order",
      });
    }

    /*
      SUCCESS
    */
    if (paymentIntent.status === "succeeded") {
      order.paymentStatus = "paid";
      order.orderStatus = "confirmed";
      order.stripePaymentIntentId = paymentIntent.id;

      if (paymentIntent.metadata?.paymentMethod) {
        order.paymentMethod = normalizeOnlinePaymentMethod(
          paymentIntent.metadata.paymentMethod,
        );
      }

      await order.save();

      emitOrderUpdate("order_confirmed", order);

      return res.status(200).json({
        message: "Payment verified successfully",
        paymentStatus: "paid",
        order,
      });
    }

    /*
      PROCESSING
    */
    if (
      paymentIntent.status === "processing" ||
      paymentIntent.status === "requires_action"
    ) {
      return res.status(200).json({
        message: "Payment is still processing",

        paymentStatus: paymentIntent.status,
      });
    }

    /*
      PAYMENT METHOD REQUIRED
    */
    if (paymentIntent.status === "requires_payment_method") {
      order.paymentStatus = "pending";

      await order.save();

      return res.status(400).json({
        message: "Payment method is required",

        paymentStatus: paymentIntent.status,
      });
    }

    /*
      FAILED
    */
    order.paymentStatus = "failed";

    order.orderStatus = "failed";

    await order.save();

    return res.status(400).json({
      message: "Payment failed",

      paymentStatus: paymentIntent.status,
    });
  } catch (error) {
    console.error("Verify Payment Error:", error);

    return res.status(500).json({
      message: error.message || "Failed to verify payment",
    });
  }
};

const findOrderForPaymentIntent = async (paymentIntent) => {
  if (!paymentIntent?.id) return null;
  let order = await Order.findOne({
    stripePaymentIntentId: paymentIntent.id,
  });
  if (!order && paymentIntent.metadata?.orderId && mongoose.Types.ObjectId.isValid(paymentIntent.metadata.orderId)) {
    order = await Order.findById(paymentIntent.metadata.orderId);
  }
  return order;
};

/*
  STRIPE WEBHOOK (payment_intent.succeeded, payment_intent.payment_failed, charge.refunded, refund.updated)
*/
const handleStripeWebhook = async (req, res) => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.error("Stripe Webhook Error: STRIPE_WEBHOOK_SECRET is not configured");
    return res.status(500).json({ message: "Stripe webhook secret is not configured" });
  }

  const sig = req.headers["stripe-signature"];
  if (!sig) {
    return res.status(400).json({ message: "Missing stripe-signature header" });
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err) {
    console.error("Stripe Webhook Signature Verification Failed:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    switch (event.type) {
      case "payment_intent.succeeded": {
        const pi = event.data.object;
        let order = await findOrderForPaymentIntent(pi);
        if (!order && pi.metadata?.addressId && pi.metadata?.userId) {
          order = await createOrderFromStripePaymentIntent(pi);
          if (order) {
            emitPaymentStatusToUser(order.user, {
              orderId: order._id,
              paymentStatus: order.paymentStatus,
              orderStatus: order.orderStatus,
            });
          }
          break;
        }
        if (!order) break;

        const expectedAmount = Math.round(Number(order.totalAmount || 0) * 100);
        if (pi.currency !== "inr" || (expectedAmount > 0 && Number(pi.amount_received || pi.amount || 0) < expectedAmount)) {
          console.warn(`Stripe webhook amount/currency mismatch for order ${order._id}`);
          break;
        }

        const alreadyPaid = order.paymentStatus === "paid" || order.paymentStatus === "refunded";
        if (!alreadyPaid) {
          order.paymentStatus = "paid";
          order.paidAt = order.paidAt || new Date();
          order.stripePaymentIntentId = pi.id;
          if (order.orderStatus === "pending" || order.orderStatus === "failed") {
            order.orderStatus = "confirmed";
          }
          if (pi.metadata?.paymentMethod) {
            order.paymentMethod = normalizeOnlinePaymentMethod(
              pi.metadata.paymentMethod,
            );
          }
          await order.save();

          emitOrderUpdate("order_confirmed", order);
          emitPaymentStatusToUser(order.user, {
            orderId: order._id,
            paymentStatus: order.paymentStatus,
            orderStatus: order.orderStatus,
          });
        }
        break;
      }

      case "payment_intent.payment_failed":
      case "payment_intent.canceled": {
        const pi = event.data.object;
        const order = await findOrderForPaymentIntent(pi);
        if (!order) break;

        if (order.paymentStatus !== "paid" && order.paymentStatus !== "refunded") {
          const wasAlreadyFailed = order.paymentStatus === "failed";
          order.paymentStatus = "failed";
          if (order.orderStatus === "pending") {
            order.orderStatus = "failed";
          }
          await order.save();

          const failureReason =
            pi.last_payment_error?.message || "Payment could not be completed.";

          emitOrderUpdate("order_payment_failed", order);
          emitPaymentStatusToUser(order.user, {
            orderId: order._id,
            paymentStatus: "failed",
            orderStatus: order.orderStatus,
            reason: failureReason,
          });

          if (!wasAlreadyFailed) {
            const shortId = order._id.toString().slice(-8).toUpperCase();
            sendNotification({
              userId: order.user,
              title: "Payment Failed",
              body: `Payment for Order #${shortId} failed: ${failureReason}`,
              type: "ORDER",
              url: `/account/orders/${order._id}`,
              orderId: order._id,
            });
          }
        }
        break;
      }

      case "charge.refunded": {
        const charge = event.data.object;
        if (!charge?.payment_intent) break;
        const order = await Order.findOne({
          stripePaymentIntentId: charge.payment_intent,
        });
        if (!order) break;

        const refundedInr =
          Math.round(Number(charge.amount_refunded || 0)) / 100;
        const latestRefundId = charge.refunds?.data?.[0]?.id || "";

        order.refundAmount = refundedInr;
        order.refundedAt = order.refundedAt || new Date();
        if (!order.stripeRefundId && latestRefundId) {
          order.stripeRefundId = latestRefundId;
        }

        const isFullRefund =
          Boolean(charge.refunded) ||
          refundedInr >= Number(order.totalAmount || 0);

        if (isFullRefund) {
          order.paymentStatus = "refunded";
          if (
            order.returnStatus &&
            !["NONE", "REJECTED", "CANCELLED", "REFUNDED"].includes(
              order.returnStatus,
            )
          ) {
            order.returnStatus = "REFUNDED";
            order.orderStatus = "returned";
            if (order.returnRequest) {
              order.returnRequest.status = "REFUNDED";
              order.returnRequest.refundMethod = "STRIPE";
              order.returnRequest.refundAmount = refundedInr;
              order.returnRequest.processedAt =
                order.returnRequest.processedAt || new Date();
              if (!order.returnRequest.stripeRefundId && latestRefundId) {
                order.returnRequest.stripeRefundId = latestRefundId;
              }
            }
          }
        }

        await order.save();
        emitOrderUpdate("order_refunded", order);
        emitPaymentStatusToUser(order.user, {
          orderId: order._id,
          paymentStatus: order.paymentStatus,
          orderStatus: order.orderStatus,
          refundAmount: refundedInr,
        });
        break;
      }

      case "refund.updated": {
        const refund = event.data.object;
        if (!refund?.payment_intent) break;
        const order = await Order.findOne({
          stripePaymentIntentId: refund.payment_intent,
        });
        if (!order) break;

        if (refund.status === "succeeded") {
          const refundedInr = Math.round(Number(refund.amount || 0)) / 100;
          if (!order.stripeRefundId && refund.id) {
            order.stripeRefundId = refund.id;
          }
          order.refundAmount = order.refundAmount || refundedInr;
          order.refundedAt = order.refundedAt || new Date();
          if (refundedInr >= Number(order.totalAmount || 0)) {
            order.paymentStatus = "refunded";
          }
          await order.save();
          emitOrderUpdate("order_refunded", order);
        } else if (refund.status === "failed" || refund.status === "canceled") {
          console.warn(
            `Stripe refund ${refund.id} for order ${order._id} ended with status: ${refund.status}`,
          );
          emitPaymentStatusToUser(order.user, {
            orderId: order._id,
            refundStatus: refund.status,
          });
        }
        break;
      }

      default:
        break;
    }

    return res.status(200).json({ received: true });
  } catch (error) {
    console.error("Stripe Webhook Processing Error:", error);
    return res.status(500).json({
      message: error.message || "Failed to process Stripe webhook",
    });
  }
};

export { createPaymentIntent, verifyPayment, handleStripeWebhook };
