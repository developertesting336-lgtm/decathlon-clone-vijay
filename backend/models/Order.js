import mongoose from "mongoose";

const orderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    name: {
      type: String,
      required: true,
    },

    image: {
      type: String,
      default: "",
    },

    price: {
      type: Number,
      required: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
    },

    size: {
      type: String,
      default: "",
    },

    color: {
      type: String,
      default: "",
    },

    customization: {
      isCustomized: { type: Boolean, default: false },
      playerName: { type: String, trim: true, maxlength: 15, default: "" },
      playerNumber: { type: String, trim: true, maxlength: 3, default: "" },
      patch: { type: String, trim: true, default: "" },
      extraFee: { type: Number, default: 0, min: 0 },
    },

    customizationKey: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    _id: false,
  },
);

const shippingAddressSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: true,
    },

    lastName: {
      type: String,
      required: true,
    },

    mobile: {
      type: String,
      required: true,
    },

    houseBuilding: {
      type: String,
      required: true,
    },

    streetLocality: {
      type: String,
      required: true,
    },

    landmark: {
      type: String,
      default: "",
    },

    pincode: {
      type: String,
      required: true,
    },

    cityState: {
      type: String,
      required: true,
    },

    addressType: {
      type: String,
      enum: ["Home", "Work", "Other"],
      default: "Home",
    },
  },
  {
    _id: false,
  },
);

const orderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    orderItems: [orderItemSchema],

    shippingAddress: {
      type: shippingAddressSchema,
      required: true,
    },

    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },

    discount: {
      type: Number,
      default: 0,
      min: 0,
    },

    bundleDiscount: {
      type: Number,
      default: 0,
      min: 0,
    },

    appliedBundle: {
      bundleId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "KitBundle",
        default: null,
      },
      title: {
        type: String,
        trim: true,
        default: "",
      },
      bundleDiscount: {
        type: Number,
        default: 0,
        min: 0,
      },
    },

    deliveryCharge: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    paymentMethod: {
      type: String,
      enum: ["COD", "CARD", "UPI", "NETBANKING", "PAYLATER", "GIFTCARD", "WALLET"],
      default: "COD",
    },

    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded"],
      default: "pending",
    },

    stripePaymentIntentId: {
      type: String,
      default: "",
      index: true,
    },

    stripeRefundId: {
      type: String,
      default: "",
    },

    refundedAt: {
      type: Date,
    },

    refundAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    paidAt: {
      type: Date,
    },

    paymentReceivedAt: {
      type: Date,
    },

    deliveredAt: {
      type: Date,
    },

    cancelledAt: {
      type: Date,
    },

    cancellationReason: {
      type: String,
      default: "",
    },

    orderStatus: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "processing",
        "shipped",
        "delivered",
        "cancelled",
        "returned",
        "failed",
      ],
      default: "pending",
    },

    couponCode: {
      type: String,
      default: "",
    },

    couponDiscount: {
      type: Number,
      default: 0,
      min: 0,
    },

    giftCardCode: {
      type: String,
      default: "",
    },

    giftCardDiscount: {
      type: Number,
      default: 0,
      min: 0,
    },

    giftCardId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GiftCard",
      default: null,
    },

    walletAmountUsed: {
      type: Number,
      default: 0,
      min: 0,
    },

    deliveryOption: {
      type: String,
      enum: ["standard", "pickup"],
      default: "standard",
    },

    trackingNumber: {
      type: String,
      unique: true,
      sparse: true,
    },

    carrier: {
      type: String,
      default: "Decathlon Demo Logistics",
    },

    estimatedDeliveryDate: {
      type: Date,
    },

    currentLocation: {
      city: {
        type: String,
        default: "",
      },
      latitude: {
        type: Number,
      },
      longitude: {
        type: Number,
      },
    },

    trackingHistory: [
      {
        status: {
          type: String,
          required: true,
        },
        location: {
          type: String,
          default: "",
        },
        description: {
          type: String,
          default: "",
        },
        timestamp: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    returnStatus: {
      type: String,
      enum: [
        "NONE",
        "REQUESTED",
        "APPROVED",
        "REJECTED",
        "PICKUP_SCHEDULED",
        "PICKED_UP",
        "RETURN_RECEIVED",
        "REFUND_PROCESSING",
        "REFUNDED",
        "CANCELLED",
      ],
      default: "NONE",
      index: true,
    },

    returnRequest: {
      requestedAt: {
        type: Date,
      },
      reason: {
        type: String,
        default: "",
      },
      details: {
        type: String,
        default: "",
      },
      items: [
        {
          product: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
          },
          name: {
            type: String,
            default: "",
          },
          image: {
            type: String,
            default: "",
          },
          price: {
              type: Number,
            default: 0,
          },
          quantity: {
            type: Number,
            default: 1,
          },
          size: {
            type: String,
            default: "",
          },
          color: {
            type: String,
            default: "",
          },
        },
      ],
      status: {
        type: String,
        enum: [
          "NONE",
          "REQUESTED",
          "APPROVED",
          "REJECTED",
          "PICKUP_SCHEDULED",
          "PICKED_UP",
          "RETURN_RECEIVED",
          "REFUND_PROCESSING",
          "REFUNDED",
          "CANCELLED",
        ],
        default: "NONE",
      },
      refundAmount: {
        type: Number,
        default: 0,
      },
      stripeRefundId: {
        type: String,
        default: "",
      },
      refundMethod: {
        type: String,
        enum: ["STRIPE", "COD_MANUAL", "WALLET", "NONE"],
        default: "NONE",
      },
      payoutDetails: {
        method: {
          type: String,
          enum: ["UPI", "BANK", "CASH", ""],
          default: "",
        },
        upiId: {
          type: String,
          trim: true,
          default: "",
        },
        accountHolderName: {
          type: String,
          trim: true,
          default: "",
        },
        accountNumber: {
          type: String,
          trim: true,
          default: "",
        },
        ifscCode: {
          type: String,
          trim: true,
          default: "",
        },
      },
      adminNote: {
        type: String,
        default: "",
      },
      pickupAddress: {
        type: String,
        default: "",
      },
      pickupDate: {
        type: Date,
      },
      stockRestored: {
        type: Boolean,
        default: false,
      },
      processedAt: {
        type: Date,
      },
    },

    exchangeStatus: {
      type: String,
      enum: [
        "NONE",
        "REQUESTED",
        "APPROVED",
        "REJECTED",
        "PICKUP_SCHEDULED",
        "PICKED_UP",
        "RECEIVED",
        "SHIPPED",
        "DELIVERED",
        "CANCELLED",
      ],
      default: "NONE",
      index: true,
    },

    exchangeRequest: {
      requestedAt: {
        type: Date,
      },
      reason: {
        type: String,
        default: "",
      },
      details: {
        type: String,
        default: "",
      },
      items: [
        {
          product: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
          },
          name: {
            type: String,
            default: "",
          },
          image: {
            type: String,
            default: "",
          },
          price: {
            type: Number,
            default: 0,
          },
          quantity: {
            type: Number,
            default: 1,
          },
          originalSize: {
            type: String,
            default: "",
          },
          newSize: {
            type: String,
            default: "",
          },
          color: {
            type: String,
            default: "",
          },
          priceDifference: {
            type: Number,
            default: 0,
          },
        },
      ],
      status: {
        type: String,
        enum: [
          "NONE",
          "REQUESTED",
          "APPROVED",
          "REJECTED",
          "PICKUP_SCHEDULED",
          "PICKED_UP",
          "RECEIVED",
          "SHIPPED",
          "DELIVERED",
          "CANCELLED",
        ],
        default: "NONE",
      },
      replacementTrackingNumber: {
        type: String,
        default: "",
      },
      replacementCarrier: {
        type: String,
        default: "Decathlon Express Logistics",
      },
      replacementLocation: {
        type: String,
        default: "",
      },
      estimatedReplacementDeliveryDate: {
        type: Date,
      },
      replacementDeliveredAt: {
        type: Date,
      },
      pickupAddress: {
        type: String,
        default: "",
      },
      pickupDate: {
        type: Date,
      },
      additionalPaymentRequired: {
        type: Number,
        default: 0,
      },
      refundDifference: {
        type: Number,
        default: 0,
      },
      stockReserved: {
        type: Boolean,
        default: false,
      },
      originalStockRestored: {
        type: Boolean,
        default: false,
      },
      adminNote: {
        type: String,
        default: "",
      },
      processedAt: {
        type: Date,
      },
    },
  },
  {
    timestamps: true,
  },
);

orderSchema.index({ createdAt: -1 });
orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ orderStatus: 1 });
orderSchema.index({ paymentStatus: 1 });

const Order = mongoose.model("Order", orderSchema);

export default Order;
