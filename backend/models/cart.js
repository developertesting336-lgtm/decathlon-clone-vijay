import mongoose from "mongoose";

const cartSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    items: [
      {
        product: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Product",
          required: true,
        },

        quantity: {
          type: Number,
          required: true,
          default: 1,
          min: 1,
        },

        size: {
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
    ],
  },
  {
    timestamps: true,
  },
);

const Cart = mongoose.model("Cart", cartSchema);

export default Cart;
