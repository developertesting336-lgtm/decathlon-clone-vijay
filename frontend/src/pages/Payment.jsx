import React, { useCallback, useEffect, useState, useRef } from "react";

import {
  FiTruck,
  FiAward,
  FiHome,
  FiArrowLeft,
  FiShield,
  FiGift,
  FiMapPin,
  FiCheck,
} from "react-icons/fi";

import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";

import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";

import { loadStripe } from "@stripe/stripe-js";

import api from "../api/axios";
import DecathlonLogo from "../components/DecathlonLogo";
import LoadingSpinner from "../components/common/LoadingSpinner";
import toast from "react-hot-toast";

import "../styles/Payment.css";

const stripeKey = process.env.REACT_APP_STRIPE_PUBLISHABLE_KEY;

const stripePromise = stripeKey ? loadStripe(stripeKey) : null;

/* =====================================================
   AUTH
===================================================== */

const getAuthConfig = () => {
  const token = localStorage.getItem("token");

  return token
    ? {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    : {};
};

/* =====================================================
   PRICE
===================================================== */

const formatPrice = (price) => {
  return `₹${Number(price || 0).toLocaleString("en-IN")}`;
};

/* =====================================================
   STRIPE PAYMENT FORM
===================================================== */

const PaymentModalShell = ({
  order,
  title,
  processing,
  errorMessage,
  submitDisabled,
  onClose,
  onSubmit,
  children,
}) => (
  <div className="stripe-modal-overlay">
    <div className="stripe-payment-modal">
      <div className="stripe-modal-header">
        <div>
          <h2>Complete Payment - {title}</h2>
          <span>{order?._id ? `Order #${order._id.slice(-8)}` : "Decathlon Checkout"}</span>
        </div>

        <button
          type="button"
          className="stripe-close-btn"
          onClick={onClose}
          disabled={processing}
        >
          ×
        </button>
      </div>

      <div className="stripe-modal-body">
        <div className="stripe-payment-total">
          <span>Amount to pay</span>
          <strong>{formatPrice(order.totalAmount)}</strong>
        </div>

        <form className="stripe-payment-form" onSubmit={onSubmit}>
          {children}

          {errorMessage && (
            <div className="stripe-payment-error">{errorMessage}</div>
          )}

          <button
            type="submit"
            className="stripe-submit-btn"
            disabled={submitDisabled}
          >
            {processing
              ? "PROCESSING PAYMENT..."
              : `PAY ${formatPrice(order.totalAmount)}`}
          </button>
        </form>
      </div>
    </div>
  </div>
);

const AlternativePaymentModal = ({
  order,
  selectedMethod,
  selectedBank,
  selectedPayLater,
  payLaterMobile,
  appliedGiftCard,
  rewardEnabled,
  onClose,
  onSuccess,
}) => {
  const [processing, setProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const title =
    selectedMethod === "netbanking"
      ? `Netbanking (${(selectedBank || "Bank").toUpperCase()})`
      : `Pay Later (${selectedPayLater.toUpperCase()})`;

  const handleSubmit = async (event) => {
    event.preventDefault();
    try {
      setProcessing(true);
      setErrorMessage("");

      if (order?._id) {
        const response = await api.put(
          `/orders/${order._id}/confirm-online`,
          { paymentMethod: selectedMethod.toUpperCase() },
          getAuthConfig(),
        );

        const confirmedOrder = response.data?.order || order;
        toast.success(`${selectedMethod.toUpperCase()} Payment successful!`);
        onSuccess(confirmedOrder._id || order._id);
      } else {
        const checkoutData = JSON.parse(
          sessionStorage.getItem("checkout_data") || "{}"
        );
        const response = await api.post(
          "/orders",
          {
            addressId: checkoutData.addressId,
            deliveryOption: checkoutData.deliveryOption || "standard",
            couponCode: checkoutData.couponCode || "",
            giftCardCode: appliedGiftCard?.code || "",
            giftCardPin: appliedGiftCard?.pin || "",
            useWallet: Boolean(rewardEnabled),
            paymentMethod: selectedMethod.toUpperCase(),
            paymentStatus: "paid",
          },
          getAuthConfig(),
        );

        const createdOrder = response.data?.order;
        if (createdOrder?._id) {
          sessionStorage.removeItem("checkout_data");
          localStorage.removeItem("pending_checkout_data");
          sessionStorage.removeItem("applied_coupon");
          sessionStorage.removeItem("applied_gift_card");
          sessionStorage.removeItem("use_wallet");
          window.dispatchEvent(new Event("cartUpdated"));

          toast.success("Payment successful! Order created.");
          onSuccess(createdOrder._id);
        } else {
          toast.error("Failed to create order after payment");
        }
      }
    } catch (error) {
      console.error("Alternative Payment Error:", error);
      const message =
        error.response?.data?.message || "Payment processing failed";
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <PaymentModalShell
      order={order}
      title={title}
      processing={processing}
      errorMessage={errorMessage}
      submitDisabled={processing}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      {selectedMethod === "netbanking" ? (
        <div className="custom-modal-panel">
          <div className="modal-method-icon bank-icon">🏦</div>
          <h4>
            Paying via {(selectedBank || "Bank").toUpperCase()} Netbanking
          </h4>
          <p className="modal-help-text">
            You are being redirected to your bank's portal. Please do not close
            or refresh this window.
          </p>
        </div>
      ) : (
        <div className="custom-modal-panel">
          <div className="modal-method-icon paylater-icon">💳</div>
          <h4>Paying via {selectedPayLater.toUpperCase()} Pay Later</h4>
          {payLaterMobile && (
            <p className="mobile-display">
              Mobile: <strong>+91 {payLaterMobile}</strong>
            </p>
          )}
          <p className="modal-help-text">
            Instant credit limit verified. Click below to complete checkout.
          </p>
        </div>
      )}
    </PaymentModalShell>
  );
};

const StripePaymentForm = ({
  order,
  clientSecret,
  selectedMethod,
  selectedUpiApp,
  vpaId,
  upiOption,
  appliedGiftCard,
  rewardEnabled,
  onClose,
  onSuccess,
}) => {
  const stripe = useStripe();
  const elements = useElements();

  const [processing, setProcessing] = useState(false);
  const [stripeReady, setStripeReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [simulatedStep, setSimulatedStep] = useState(1);

  const handleStripeReady = () => {
    console.log("Stripe PaymentElement mounted");
    setStripeReady(true);
  };

  const handleStripeLoadError = (event) => {
    console.error("Stripe PaymentElement Load Error:", event?.error);
    setStripeReady(false);
    setErrorMessage(event?.error?.message || "Unable to load payment form");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (selectedMethod === "card") {
      if (!stripe) {
        toast.error("Stripe is not ready");
        return;
      }
      if (!elements) {
        toast.error("Stripe Elements is not ready");
        return;
      }
      if (!stripeReady) {
        toast.error("Payment form is still loading");
        return;
      }

      try {
        setProcessing(true);
        setErrorMessage("");

        const result = await stripe.confirmPayment({
          elements,
          confirmParams: {
            return_url: order?._id
              ? `${window.location.origin}/payment/${order._id}`
              : `${window.location.origin}/payment`,
          },
          redirect: "if_required",
        });

        if (result.error) {
          console.error("Stripe Payment Error:", result.error);
          const message = result.error.message || "Payment failed";
          setErrorMessage(message);
          toast.error(message);
          return;
        }

        const paymentIntent = result.paymentIntent;
        if (!paymentIntent?.id) {
          toast.error("Payment Intent was not returned");
          return;
        }

        if (order?._id) {
          const response = await api.post(
            "/payment/verify-payment",
            {
              paymentIntentId: paymentIntent.id,
              orderId: order._id,
            },
            getAuthConfig(),
          );

          if (response.data?.paymentStatus === "paid") {
            toast.success("Payment successful");
            onSuccess(response.data?.order?._id || order._id);
            return;
          }

          toast.error(response.data?.message || "Payment verification failed");
        } else {
          const checkoutData = JSON.parse(
            sessionStorage.getItem("checkout_data") || "{}"
          );
          const orderRes = await api.post(
            "/orders",
            {
              addressId: checkoutData.addressId,
              deliveryOption: checkoutData.deliveryOption || "standard",
              couponCode: checkoutData.couponCode || "",
              giftCardCode: appliedGiftCard?.code || "",
              giftCardPin: appliedGiftCard?.pin || "",
              useWallet: Boolean(rewardEnabled),
              paymentMethod: selectedMethod === "upi" ? "UPI" : "CARD",
              paymentStatus: "paid",
              stripePaymentIntentId: paymentIntent.id,
            },
            getAuthConfig(),
          );

          const createdOrder = orderRes.data?.order;
          if (createdOrder?._id) {
            sessionStorage.removeItem("checkout_data");
            localStorage.removeItem("pending_checkout_data");
            sessionStorage.removeItem("applied_coupon");
            sessionStorage.removeItem("applied_gift_card");
            window.dispatchEvent(new Event("cartUpdated"));

            toast.success("Payment successful! Order created.");
            onSuccess(createdOrder._id);
            return;
          }
          toast.error("Failed to create order after payment");
        }
      } catch (error) {
        console.error("Stripe Payment Exception:", error);
        const message =
          error.response?.data?.message || error.message || "Payment failed";
        setErrorMessage(message);
        toast.error(message);
      } finally {
        setProcessing(false);
      }
    } else if (selectedMethod === "upi") {
      if (!stripe) {
        toast.error("Stripe is still loading. Please wait.");
        return;
      }

      if (!clientSecret) {
        toast.error("Stripe payment session is missing. Please close and retry.");
        return;
      }

      try {
        setProcessing(true);
        setErrorMessage("");
        setSimulatedStep(1);

        const customerName =
          `${order.shippingAddress?.firstName || ""} ${order.shippingAddress?.lastName || ""}`.trim() ||
          "Decathlon Customer";

        const line1 =
          order.shippingAddress?.houseBuilding
            ? `${order.shippingAddress.houseBuilding}, ${order.shippingAddress?.streetLocality || ""}`.trim()
            : order.shippingAddress?.streetLocality || "Main Address";

        const cityStateParts = (order.shippingAddress?.cityState || "").split(",");
        const city = cityStateParts[0]?.trim() || "Bengaluru";
        const state = cityStateParts[1]?.trim() || "Karnataka";
        const postalCode = order.shippingAddress?.pincode || "560001";

        setSimulatedStep(2);

        const result = await stripe.confirmPayment({
          clientSecret,
          confirmParams: {
            return_url: order?._id
              ? `${window.location.origin}/payment/${order._id}`
              : `${window.location.origin}/payment`,
            payment_method_data: {
              type: "upi",
              billing_details: {
                name: customerName,
                address: {
                  line1: line1,
                  city: city,
                  state: state,
                  postal_code: postalCode,
                  country: "IN",
                },
              },
            },
          },
        });

        if (result?.error) {
          console.error("Stripe UPI Error:", result.error);
          const message = result.error.message || "UPI payment failed";
          setErrorMessage(message);
          toast.error(message);
          setProcessing(false);
          setSimulatedStep(1);
          return;
        }

        if (result?.paymentIntent?.status === "succeeded") {
          if (order?._id) {
            const response = await api.post(
              "/payment/verify-payment",
              {
                paymentIntentId: result.paymentIntent.id,
                orderId: order._id,
              },
              getAuthConfig(),
            );

            if (response.data?.paymentStatus === "paid") {
              toast.success("UPI payment successful!");
              onSuccess(response.data?.order?._id || order._id);
              return;
            }
          } else {
            const checkoutData = JSON.parse(
              sessionStorage.getItem("checkout_data") || "{}"
            );
            const orderRes = await api.post(
              "/orders",
              {
                addressId: checkoutData.addressId,
                deliveryOption: checkoutData.deliveryOption || "standard",
                couponCode: checkoutData.couponCode || "",
                giftCardCode: appliedGiftCard?.code || "",
                giftCardPin: appliedGiftCard?.pin || "",
                useWallet: Boolean(rewardEnabled),
                paymentMethod: "UPI",
                paymentStatus: "paid",
                stripePaymentIntentId: result.paymentIntent.id,
              },
              getAuthConfig(),
            );

            const createdOrder = orderRes.data?.order;
            if (createdOrder?._id) {
              sessionStorage.removeItem("checkout_data");
              localStorage.removeItem("pending_checkout_data");
              sessionStorage.removeItem("applied_coupon");
              sessionStorage.removeItem("applied_gift_card");
              window.dispatchEvent(new Event("cartUpdated"));

              toast.success("UPI payment successful! Order created.");
              onSuccess(createdOrder._id);
              return;
            }
          }
        }
      } catch (error) {
        console.error("Stripe UPI Exception:", error);
        const message =
          error.response?.data?.message ||
          error.message ||
          "Failed to initiate UPI payment";
        setErrorMessage(message);
        toast.error(message);
        setProcessing(false);
        setSimulatedStep(1);
      }
    }
  };

  const getMethodTitle = () => {
    if (selectedMethod === "upi") {
      const appMap = {
        gpay: "GPAY",
        phonepe: "PHONEPE",
        paytm: "PAYTM",
        bhim: "BHIM",
      };
      const appName =
        upiOption === "apps"
          ? appMap[selectedUpiApp] || "GPAY"
          : vpaId || "VPA";
      return `UPI (${appName})`;
    }
    return "Credit / Debit Card";
  };

  const getUpiDisplayName = () => {
    if (upiOption === "apps") {
      if (selectedUpiApp === "gpay") return "GPAY";
      if (selectedUpiApp === "phonepe") return "PHONEPE";
      if (selectedUpiApp === "paytm") return "PAYTM";
      if (selectedUpiApp === "bhim") return "BHIM UPI";
      return selectedUpiApp.toUpperCase();
    }
    return "UPI VPA";
  };

  return (
    <PaymentModalShell
      order={order}
      title={getMethodTitle()}
      processing={processing}
      errorMessage={errorMessage}
      submitDisabled={
        selectedMethod === "card"
          ? !stripe || !elements || !stripeReady || processing
          : !stripe || processing
      }
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      {selectedMethod === "card" ? (
        <div className="stripe-element-wrapper">
          {!stripeReady && (
            <div className="stripe-element-loading">
              Loading secure payment form...
            </div>
          )}
          <PaymentElement
            onReady={handleStripeReady}
            onLoadError={handleStripeLoadError}
          />
        </div>
      ) : (
        <div className="custom-modal-panel">
          <div className="modal-method-icon upi-icon">📲</div>
          <h4>Paying via {getUpiDisplayName()}</h4>
          {upiOption === "vpa" && (
            <p className="vpa-display">
              ID: <strong>{vpaId || "user@upi"}</strong>
            </p>
          )}

          <div className="upi-progress-box">
            <div className={`step-dot ${simulatedStep >= 1 ? "done" : ""}`}>
              1. Sending Request
            </div>
            <div className="step-line" />
            <div className={`step-dot ${simulatedStep >= 2 ? "done" : ""}`}>
              2. Confirming Payment
            </div>
          </div>

          <p className="modal-help-text">
            {processing
              ? "Connecting to Stripe Test Mode UPI simulator... Please wait."
              : "Click below to proceed to Stripe Test Mode UPI authorization."}
          </p>
        </div>
      )}
    </PaymentModalShell>
  );
};
/* =====================================================
   PAYMENT PAGE
===================================================== */

const Payment = () => {
  const navigate = useNavigate();

  const { orderId: rawOrderId } = useParams();
  const orderId =
    rawOrderId && rawOrderId !== "null" && rawOrderId !== "undefined"
      ? rawOrderId
      : null;

  const [searchParams] = useSearchParams();

  const [order, setOrder] = useState(null);

  const [selectedMethod, setSelectedMethod] = useState("upi");

  // UPI State
  const [selectedUpiApp, setSelectedUpiApp] = useState("gpay");
  const [upiOption, setUpiOption] = useState("apps"); // 'apps' | 'vpa'
  const [vpaId, setVpaId] = useState("");

  // Netbanking State
  const [selectedBank, setSelectedBank] = useState("hdfc");

  // PayLater State
  const [selectedPayLater, setSelectedPayLater] = useState("simpl");
  const [payLaterMobile, setPayLaterMobile] = useState("");

  // Gift Card Redemption State
  const [giftCardCodeInput, setGiftCardCodeInput] = useState("");
  const [giftCardPinInput, setGiftCardPinInput] = useState("");
  const [applyingGiftCard, setApplyingGiftCard] = useState(false);
  const giftCardInputRef = useRef(null);
  const [appliedGiftCard, setAppliedGiftCard] = useState(() => {
    try {
      const saved = sessionStorage.getItem("applied_gift_card");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [loading, setLoading] = useState(true);

  const [paymentLoading, setPaymentLoading] = useState(false);

  const [creatingIntent, setCreatingIntent] = useState(false);

  const [clientSecret, setClientSecret] = useState("");

  const [showStripe, setShowStripe] = useState(false);

  const [showAltModal, setShowAltModal] = useState(false);

  const [rewardEnabled, setRewardEnabled] = useState(() => {
    try {
      return sessionStorage.getItem("use_wallet") === "true";
    } catch {
      return false;
    }
  });

  const [rewardBalance, setRewardBalance] = useState(0);
  const [loyaltyPoints, setLoyaltyPoints] = useState(0);
  const [loyaltyConversionRate, setLoyaltyConversionRate] = useState(0.5);
  const [minRedeemPoints, setMinRedeemPoints] = useState(100);
  const [selectedRedeemPoints, setSelectedRedeemPoints] = useState(100);
  const [redeemingPoints, setRedeemingPoints] = useState(false);

  const hasVerifiedRedirectRef = useRef(false);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token || orderId) return;
    api
      .get("/loyalty/summary", getAuthConfig())
      .then((res) => {
        const pts = Number(res.data?.loyaltyPoints || 0);
        const minPts = Number(res.data?.minRedeemPoints || 100);
        setRewardBalance(Number(res.data?.walletBalance || 0));
        setLoyaltyPoints(pts);
        setLoyaltyConversionRate(Number(res.data?.conversionRate || 0.5));
        setMinRedeemPoints(minPts);
        const maxRedeemable = Math.floor(pts / 100) * 100;
        if (maxRedeemable >= minPts) {
          setSelectedRedeemPoints(maxRedeemable);
        }
      })
      .catch(() => {});
  }, [orderId]);

  /* =====================================================
     FETCH ORDER OR LOAD CHECKOUT SESSION
  ===================================================== */

  const fetchOrder = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Please login first", { id: "login-required" });
      navigate("/login");
      return;
    }

    try {
      setLoading(true);

      if (orderId) {
        const response = await api.get(`/orders/${orderId}`, getAuthConfig());
        const orderData = response.data?.order;
        if (!orderData) {
          toast.error("Order not found");
          navigate("/cart");
          return;
        }
        setOrder(orderData);
        return;
      }

      // Direct checkout mode (order created only upon payment/COD selection)
      const rawCheckout = sessionStorage.getItem("checkout_data");
      const checkoutData = rawCheckout ? JSON.parse(rawCheckout) : null;

      const cartRes = await api.get("/cart", getAuthConfig());
      const items = cartRes.data?.cart?.items || [];
      const cartBundleSummary = cartRes.data?.bundleSummary || null;

      if (!items.length) {
        toast.error("Your cart is empty");
        navigate("/cart");
        return;
      }

      let address = checkoutData?.selectedAddress;
      if (!address && checkoutData?.addressId) {
        try {
          const addrRes = await api.get("/addresses", getAuthConfig());
          const addresses = addrRes.data?.addresses || [];
          address =
            addresses.find((a) => a._id === checkoutData.addressId) ||
            addresses[0];
        } catch {
          address = null;
        }
      }

      if (!address) {
        toast.error("Please select a delivery address");
        navigate("/checkout/cart/delivery");
        return;
      }

      let subtotal = 0;
      let totalMRP = 0;
      const orderItems = items.map((item) => {
        const prod = item.product || {};
        const variants = Array.isArray(prod.variants) ? prod.variants : [];
        const itemSize = String(item.size || "").trim().toLowerCase();
        const itemColor = String(item.color || "").trim().toLowerCase();
        const matchedVariant =
          variants.length > 0 && (itemSize || itemColor)
            ? variants.find(
                (v) =>
                  String(v?.size || "").trim().toLowerCase() === itemSize &&
                  String(v?.color || "").trim().toLowerCase() === itemColor
              ) ||
              (itemSize
                ? variants.find(
                    (v) =>
                      String(v?.size || "").trim().toLowerCase() === itemSize &&
                      (!v?.color || !itemColor)
                  )
                : null)
            : null;
        const basePrice = Number(prod.discountPrice || prod.price || 0);
        const variantOrBasePrice =
          matchedVariant && Number(matchedVariant.price) > 0
            ? Number(matchedVariant.price)
            : basePrice;
        const customExtra = item?.customization?.isCustomized
          ? Math.max(0, Number(item.customization.extraFee || 0))
          : 0;
        const price = variantOrBasePrice + customExtra;
        const mrp = Number(prod.price || variantOrBasePrice || 0);
        subtotal += price * (item.quantity || 1);
        totalMRP += mrp * (item.quantity || 1);
        return {
          product: prod._id,
          name: prod.name || "",
          image: prod.images?.[0] || "",
          price,
          mrp,
          quantity: item.quantity || 1,
          size: item.size || "",
          color: item.color || "",
          customization: item.customization || null,
        };
      });

      const deliveryOption = checkoutData?.deliveryOption || "standard";
      const deliveryCharge =
        deliveryOption === "standard" ? (subtotal >= 999 ? 0 : 49) : 0;

      let couponDiscount = 0;
      let coupon = checkoutData?.appliedCoupon;
      if (!coupon) {
        try {
          const savedCoupon = sessionStorage.getItem("applied_coupon");
          if (savedCoupon) coupon = JSON.parse(savedCoupon);
        } catch {
          coupon = null;
        }
      }
      if (coupon) {
        couponDiscount = Number(
          coupon.discountAmount ?? coupon.discount ?? 0,
        );
      }

      const customFeeTotal = orderItems.reduce(
        (sum, it) =>
          sum +
          (it?.customization?.isCustomized
            ? Math.max(0, Number(it.customization.extraFee || 0))
            : 0) *
            Number(it.quantity || 1),
        0,
      );
      const discount = Math.max(0, totalMRP - Math.max(0, subtotal - customFeeTotal));
      const bundleDiscount = Math.min(
        subtotal,
        Math.max(0, Number(cartBundleSummary?.bundleDiscount || 0)),
      );
      const totalAmount = Math.max(
        0,
        subtotal - couponDiscount - bundleDiscount + deliveryCharge,
      );

      setOrder({
        _id: null,
        user: null,
        orderItems,
        shippingAddress: address,
        subtotal,
        totalMRP: totalMRP > 0 ? totalMRP : subtotal,
        discount,
        bundleDiscount,
        appliedBundle: cartBundleSummary?.appliedBundle || null,
        couponDiscount,
        couponCode:
          checkoutData?.couponCode || coupon?.couponCode || coupon?.code || "",
        deliveryCharge,
        totalAmount,
        paymentStatus: "pending",
        orderStatus: "pending",
        deliveryOption,
      });
    } catch (error) {
      console.error("Fetch Order Error:", error);

      if (error.response?.status === 401) {
        toast.error("Please login first", { id: "login-required" });
        navigate("/login");
        return;
      }

      toast.error(error.response?.data?.message || "Failed to load order");
      navigate("/cart");
    } finally {
      setLoading(false);
    }
  }, [orderId, navigate]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  /* =====================================================
     VERIFY REDIRECT PAYMENT
  ===================================================== */

  const verifyRedirectPayment = useCallback(async () => {
    const paymentIntentClientSecret = searchParams.get(
      "payment_intent_client_secret",
    );

    const paymentIntentId = searchParams.get("payment_intent");
    const redirectStatus = searchParams.get("redirect_status");

    if (!paymentIntentClientSecret || !paymentIntentId) {
      return;
    }

    if (hasVerifiedRedirectRef.current) {
      return;
    }
    hasVerifiedRedirectRef.current = true;

    if (!stripePromise) {
      toast.error("Stripe publishable key is missing");
      return;
    }

    try {
      setLoading(true);

      const stripe = await stripePromise;

      if (!stripe) {
        toast.error("Stripe failed to load");
        return;
      }

      const result = await stripe.retrievePaymentIntent(
        paymentIntentClientSecret,
      );

      if (result.error) {
        throw new Error(result.error.message);
      }

      const paymentIntent = result.paymentIntent;

      if (!paymentIntent) {
        toast.error("Payment details not found");
        navigate(orderId ? `/payment/${orderId}` : "/payment", { replace: true });
        return;
      }

      // Check if the user declined or failed the test payment in Stripe
      if (
        paymentIntent.status === "requires_payment_method" ||
        paymentIntent.status === "canceled" ||
        redirectStatus === "failed"
      ) {
        toast.error("Payment was declined or cancelled. You can try again.");
        navigate(orderId ? `/payment/${orderId}` : "/payment", { replace: true });
        return;
      }

      if (paymentIntent.status === "succeeded") {
        if (orderId) {
          const response = await api.post(
            "/payment/verify-payment",
            {
              paymentIntentId: paymentIntent.id,
              orderId,
            },
            getAuthConfig(),
          );

          if (response.data?.paymentStatus === "paid") {
            toast.success("Payment verified successfully!", {
              id: "payment-verified-success",
            });
            navigate(`/order-success/${orderId}`, {
              replace: true,
            });
            return;
          } else {
            toast.error(
              response.data?.message || `Payment status: ${paymentIntent.status}`,
            );
            navigate(`/payment/${orderId}`, { replace: true });
            return;
          }
        } else {
          // Direct checkout mode: Order is created after online payment succeeds
          const rawCheckout =
            sessionStorage.getItem("checkout_data") ||
            localStorage.getItem("pending_checkout_data");
          const checkoutData = rawCheckout ? JSON.parse(rawCheckout) : {};

          let addressId = checkoutData.addressId;
          if (!addressId) {
            try {
              const addrRes = await api.get("/addresses", getAuthConfig());
              const addresses = addrRes.data?.addresses || [];
              const def = addresses.find((a) => a.isDefault) || addresses[0];
              addressId = def?._id;
            } catch (err) {
              console.error("Address fallback error:", err);
            }
          }

          if (!addressId) {
            toast.error("Delivery address missing. Please return to checkout.");
            navigate("/checkout/cart/delivery", { replace: true });
            return;
          }

          const savedGiftCard = (() => {
            try {
              const rawGc = sessionStorage.getItem("applied_gift_card");
              return rawGc ? JSON.parse(rawGc) : null;
            } catch {
              return null;
            }
          })();

          const savedUseWallet = sessionStorage.getItem("use_wallet") === "true";

          const orderRes = await api.post(
            "/orders",
            {
              addressId,
              deliveryOption: checkoutData.deliveryOption || "standard",
              couponCode: checkoutData.couponCode || "",
              giftCardCode: savedGiftCard?.code || "",
              giftCardPin: savedGiftCard?.pin || "",
              useWallet: savedUseWallet,
              paymentMethod:
                paymentIntent.payment_method_types?.[0] === "upi"
                  ? "UPI"
                  : checkoutData.paymentMethod || "UPI",
              paymentStatus: "paid",
              stripePaymentIntentId: paymentIntent.id,
            },
            getAuthConfig(),
          );

          const createdOrder = orderRes.data?.order;
          if (createdOrder?._id) {
            sessionStorage.removeItem("checkout_data");
            localStorage.removeItem("pending_checkout_data");
            sessionStorage.removeItem("applied_coupon");
            sessionStorage.removeItem("applied_gift_card");
            sessionStorage.removeItem("use_wallet");
            window.dispatchEvent(new Event("cartUpdated"));

            toast.success("Payment verified! Order placed successfully.", {
              id: "payment-verified-success",
            });
            navigate(`/order-success/${createdOrder._id}`, { replace: true });
            return;
          }

          toast.error(
            orderRes.data?.message || "Failed to create order after payment",
          );
          navigate("/payment", { replace: true });
          return;
        }
      }
    } catch (error) {
      console.error("Redirect Verification Error:", error);

      toast.error(
        error.response?.data?.message ||
          error.message ||
          "Payment verification failed",
      );
      navigate(orderId ? `/payment/${orderId}` : "/payment", { replace: true });
    } finally {
      setLoading(false);
    }
  }, [searchParams, orderId, navigate]);

  useEffect(() => {
    verifyRedirectPayment();
  }, [verifyRedirectPayment]);

  /* =====================================================
     START ONLINE PAYMENT
  ===================================================== */

  const startOnlinePayment = async () => {
    if (orderId && !order?._id) {
      toast.error("Order not found");
      return;
    }

    if (order?.paymentStatus === "paid") {
      toast.success("Order is already paid");
      return;
    }

    if (order?.orderStatus === "cancelled") {
      toast.error("This order is cancelled");
      return;
    }

    if (selectedMethod === "upi" && upiOption === "vpa") {
      if (!/^[\w.-]+@[\w.-]+$/.test(vpaId.trim())) {
        toast.error("Please enter a valid UPI ID (e.g. name@okhdfcbank)");
        return;
      }
    }

    if (selectedMethod === "netbanking" || selectedMethod === "paylater") {
      if (selectedMethod === "netbanking" && !selectedBank) {
        toast.error("Please select a bank");
        return;
      }
      if (
        selectedMethod === "paylater" &&
        payLaterMobile.trim() &&
        !/^\d{10}$/.test(payLaterMobile.trim())
      ) {
        toast.error("Please enter a valid 10-digit mobile number");
        return;
      }
      setShowAltModal(true);
      return;
    }

    if (!stripePromise) {
      toast.error("Stripe is not configured");
      console.error("REACT_APP_STRIPE_PUBLISHABLE_KEY is missing");
      return;
    }

    try {
      setCreatingIntent(true);

      /*
       * Clear old Stripe state before
       * creating a new PaymentIntent.
       */
      setShowStripe(false);
      setClientSecret("");

      sessionStorage.setItem("use_wallet", String(Boolean(rewardEnabled)));

      const paymentMethod = selectedMethod === "upi" ? "UPI" : "CARD";
      const checkoutData = JSON.parse(
        sessionStorage.getItem("checkout_data") || "{}"
      );

      const payload = orderId
        ? {
            orderId: order._id,
            paymentMethod,
          }
        : {
            paymentMethod,
            addressId: checkoutData.addressId,
            deliveryOption: checkoutData.deliveryOption || order?.deliveryOption || "standard",
            couponCode: checkoutData.couponCode || order?.couponCode || "",
            giftCardCode: appliedGiftCard?.code || "",
            giftCardPin: appliedGiftCard?.pin || "",
            useWallet: Boolean(rewardEnabled),
          };

      const response = await api.post(
        "/payment/create-payment-intent",
        payload,
        getAuthConfig(),
      );

      console.log("Create PaymentIntent:", response.data);

      const secret = response.data?.clientSecret;

      if (!secret || typeof secret !== "string") {
        toast.error("Client secret was not received");
        console.error("Invalid clientSecret:", response.data);
        return;
      }

      /*
       * Set secret first.
       */
      setClientSecret(secret);

      /*
       * Then open Stripe.
       */
      setShowStripe(true);
    } catch (error) {
      console.error("Create Payment Intent Error:", error);

      if (error.response?.status === 401) {
        toast.error("Please login first");
        navigate("/login");
        return;
      }

      toast.error(error.response?.data?.message || "Unable to start payment");
    } finally {
      setCreatingIntent(false);
    }
  };

  /* =====================================================
     COD
  ===================================================== */

  const handleCOD = async () => {
    if (orderId && !order?._id) {
      toast.error("Order not found");
      return;
    }

    if (order?.paymentStatus === "paid") {
      toast.error("Order is already paid");
      return;
    }

    if (order?.orderStatus === "cancelled") {
      toast.error("This order is cancelled");
      return;
    }

    try {
      setPaymentLoading(true);

      if (orderId) {
        const response = await api.put(
          `/orders/${order._id}/cod`,
          {},
          getAuthConfig(),
        );

        const confirmedOrder = response.data?.order;
        if (!confirmedOrder?._id) {
          toast.error("Failed to confirm order");
          return;
        }

        toast.success("Order placed successfully");
        navigate(`/order-success/${confirmedOrder._id}`);
        return;
      }

      // Create COD order only when COD is selected and submitted!
      const checkoutData = JSON.parse(
        sessionStorage.getItem("checkout_data") || "{}"
      );
      if (!checkoutData.addressId && !order?.shippingAddress?._id) {
        toast.error("Delivery address missing. Please return to checkout.");
        navigate("/checkout/cart/delivery");
        return;
      }

      const response = await api.post(
        "/orders",
        {
          addressId: checkoutData.addressId || order?.shippingAddress?._id,
          deliveryOption: checkoutData.deliveryOption || order?.deliveryOption || "standard",
          couponCode: checkoutData.couponCode || order?.couponCode || "",
          giftCardCode: appliedGiftCard?.code || "",
          giftCardPin: appliedGiftCard?.pin || "",
          useWallet: Boolean(rewardEnabled),
          paymentMethod: "COD",
        },
        getAuthConfig(),
      );

      const createdOrder = response.data?.order;
      if (!createdOrder?._id) {
        toast.error("Failed to place order");
        return;
      }

      sessionStorage.removeItem("checkout_data");
      sessionStorage.removeItem("applied_coupon");
      sessionStorage.removeItem("applied_gift_card");
      window.dispatchEvent(new Event("cartUpdated"));

      toast.success("Order placed successfully");
      navigate(`/order-success/${createdOrder._id}`);
    } catch (error) {
      console.error("COD Error:", error);

      if (error.response?.status === 401) {
        toast.error("Please login first");
        navigate("/login");
        return;
      }

      toast.error(error.response?.data?.message || "Failed to place COD order");
    } finally {
      setPaymentLoading(false);
    }
  };

  /* =====================================================
     PAYMENT SUCCESS
  ===================================================== */

  const handlePaymentSuccess = (successOrderId) => {
    setShowStripe(false);
    setClientSecret("");

    navigate(`/order-success/${successOrderId}`);
  };

  /* =====================================================
     ORDER DATA
  ===================================================== */

  const orderItems = order?.orderItems || [];

  const subtotal = Number(order?.subtotal || 0);

  const discount = Number(order?.discount || 0);

  const bundleDiscount = Number(order?.bundleDiscount || 0);

  const couponDiscount = Number(order?.couponDiscount || 0);

  const couponCode = order?.couponCode || "";

  const deliveryCharge = Number(order?.deliveryCharge || 0);

  const baseOrderTotal = Number(order?.totalAmount || 0);
  const giftCardDiscount = orderId
    ? Number(order?.giftCardDiscount || 0)
    : Math.min(Number(appliedGiftCard?.applicableAmount || 0), baseOrderTotal);
  const afterGiftCardTotal = Math.max(
    0,
    baseOrderTotal - (orderId ? 0 : giftCardDiscount)
  );
  const walletUsed = orderId
    ? Number(order?.walletAmountUsed || 0)
    : rewardEnabled
    ? Math.min(rewardBalance, afterGiftCardTotal)
    : 0;
  const totalAmount = Math.max(0, afterGiftCardTotal - (orderId ? 0 : walletUsed));

  const totalMRP = Number(
    order?.totalMRP ||
      (subtotal + (discount > couponDiscount ? discount - couponDiscount : discount))
  );

  const address = order?.shippingAddress;
  const addressType = address?.addressType || "Home";
  const recipientName = address?.name || address?.fullName || "";
  const recipientPhone = address?.phone || address?.mobileNumber || "";
  const formattedAddressText = address
    ? [
        address.houseBuilding,
        address.streetLocality,
        address.landmark,
        address.cityState,
        address.pincode ? `${address.pincode}` : "",
      ]
        .filter(Boolean)
        .join(", ")
    : "No delivery address specified";

  const totalSavings =
    discount + bundleDiscount + couponDiscount + giftCardDiscount + walletUsed;

  const handleApplyGiftCard = async (e) => {
    e.preventDefault();
    if (!giftCardCodeInput.trim() || !giftCardPinInput.trim()) {
      toast.error("Enter gift card code and 4-digit PIN");
      return;
    }
    try {
      setApplyingGiftCard(true);
      const res = await api.post(
        "/gift-cards/validate-redemption",
        {
          code: giftCardCodeInput.trim(),
          pin: giftCardPinInput.trim(),
          orderAmount: baseOrderTotal,
        },
        getAuthConfig()
      );
      const gcData = {
        code: res.data.code,
        pin: giftCardPinInput.trim(),
        balance: res.data.balance,
        applicableAmount: res.data.applicableAmount,
      };
      setAppliedGiftCard(gcData);
      sessionStorage.setItem("applied_gift_card", JSON.stringify(gcData));
      toast.success(`Gift card applied (-${formatPrice(gcData.applicableAmount)})`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Invalid gift card or PIN");
    } finally {
      setApplyingGiftCard(false);
    }
  };

  const handleRemoveGiftCard = () => {
    setAppliedGiftCard(null);
    sessionStorage.removeItem("applied_gift_card");
    setGiftCardCodeInput("");
    setGiftCardPinInput("");
    toast.success("Gift card removed");
  };

  const handleGiftCardFullPayment = async () => {
    try {
      setPaymentLoading(true);
      const checkoutData = JSON.parse(
        sessionStorage.getItem("checkout_data") || "{}"
      );
      const response = await api.post(
        "/orders",
        {
          addressId: checkoutData.addressId || order?.shippingAddress?._id,
          deliveryOption: checkoutData.deliveryOption || order?.deliveryOption || "standard",
          couponCode: checkoutData.couponCode || order?.couponCode || "",
                  giftCardCode: appliedGiftCard?.code || "",
          giftCardPin: appliedGiftCard?.pin || "",
          useWallet: Boolean(rewardEnabled),
          paymentMethod: appliedGiftCard ? "GIFTCARD" : "WALLET",
        },
        getAuthConfig()
      );
      const createdOrder = response.data?.order;
      if (!createdOrder?._id) {
        toast.error("Failed to place order");
        return;
      }
      sessionStorage.removeItem("checkout_data");
      sessionStorage.removeItem("applied_coupon");
      sessionStorage.removeItem("applied_gift_card");
      sessionStorage.removeItem("use_wallet");
      window.dispatchEvent(new Event("cartUpdated"));
      toast.success(
        appliedGiftCard
          ? "Order paid with Gift Card!"
          : "Order paid with Decathlon Wallet!"
      );
      navigate(`/order-success/${createdOrder._id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Gift card redemption failed");
    } finally {
      setPaymentLoading(false);
    }
  };

  const handleRedeemLoyaltyAtCheckout = async () => {
    if (redeemingPoints || loyaltyPoints < minRedeemPoints) return;
    try {
      setRedeemingPoints(true);
      const res = await api.post(
        "/loyalty/redeem",
        { points: selectedRedeemPoints },
        getAuthConfig()
      );
      const newWallet = Number(res.data?.walletBalance ?? rewardBalance);
      const newPoints = Number(res.data?.loyaltyPoints ?? loyaltyPoints);
      setRewardBalance(newWallet);
      setLoyaltyPoints(newPoints);
      const nextMax = Math.floor(newPoints / 100) * 100;
      if (nextMax >= minRedeemPoints) {
        setSelectedRedeemPoints(nextMax);
      }
      setRewardEnabled(true);
      sessionStorage.setItem("use_wallet", "true");
      toast.success(
        res.data?.message ||
          `Redeemed ${selectedRedeemPoints} pts to Decathlon Wallet!`
      );
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Failed to redeem loyalty points"
      );
    } finally {
      setRedeemingPoints(false);
    }
  };

  /* =====================================================
     LOADING
  ===================================================== */

  if (loading) {
    return (
      <div className="payment-page">
        <header className="payment-top-header">
          <div className="header-content-inner">
            <DecathlonLogo />
          </div>
        </header>
        <LoadingSpinner message="Loading payment details..." minHeight="60vh" size="large" />
      </div>
    );
  }

  if (!order) {
    return null;
  }

  return (
    <>
      <main className="payment-page">
        {/* HEADER */}
        <header className="payment-top-navbar">
          <div className="payment-navbar-inner">
            <button
              type="button"
              className="payment-nav-back-btn"
              onClick={() => navigate("/checkout/cart/delivery")}
            >
              <FiArrowLeft />
              <span>Back to Delivery</span>
            </button>

            <Link to="/" className="payment-navbar-logo" title="Decathlon">
              <DecathlonLogo height={24} />
            </Link>

            <div className="payment-secure-badge">
              <FiShield />
              <span>100% SECURE CHECKOUT</span>
            </div>
          </div>
        </header>

        {/* 3-STEP PROGRESS INDICATOR */}
        <div className="payment-steps-container">
          <div className="payment-step completed">
            <span className="step-num">✓</span>
            <span className="step-label">Cart</span>
          </div>
          <div className="payment-step-line active" />
          <div className="payment-step completed">
            <span className="step-num">✓</span>
            <span className="step-label">Delivery</span>
          </div>
          <div className="payment-step-line active" />
          <div className="payment-step active">
            <span className="step-num">3</span>
            <span className="step-label">Payment</span>
          </div>
        </div>

        {/* MAIN */}

        <div className="payment-container">
          {/* LEFT */}

          <section className="payment-left">
            <div className="gift-card-section">
              <div className="gift-card-card">
                <div className="gift-card-header">
                  <div className="gift-card-title-group">
                    <div className="gift-icon-box">
                      <FiGift className="gift-icon" />
                    </div>
                    <div>
                      <h3>Have a Gift Card or Voucher?</h3>
                      <p>Redeem your gift card balance or promo voucher code</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="gift-card-btn"
                    onClick={() => {
                      if (orderId) {
                        toast.error("Gift cards can only be applied on new checkout orders");
                        return;
                      }
                      if (giftCardInputRef.current) {
                        giftCardInputRef.current.scrollIntoView({
                          behavior: "smooth",
                          block: "center",
                        });
                        giftCardInputRef.current.focus();
                      }
                    }}
                  >
                    <span>{appliedGiftCard ? "✓" : "+"}</span>{" "}
                    {appliedGiftCard ? "GIFT CARD APPLIED" : "ADD GIFT CARD"}
                  </button>
                </div>
                <div className="gift-links">
                  <span>Wallet &amp; Gift card</span>
                  <a href="#terms">Terms &amp; Conditions</a>
                </div>
              </div>
            </div>

            <h2 className="payment-method-title">
              Pay with other payment methods
            </h2>

            <div className="payment-methods">
              {/* SIDEBAR */}

              <div className="payment-method-sidebar">
                <button
                  type="button"
                  className={
                    selectedMethod === "upi"
                      ? "payment-method active"
                      : "payment-method"
                  }
                  onClick={() => setSelectedMethod("upi")}
                >
                  <strong>UPI</strong>

                  <span>Instant payment using UPI app</span>
                </button>

                <button
                  type="button"
                  className={
                    selectedMethod === "card"
                      ? "payment-method active"
                      : "payment-method"
                  }
                  onClick={() => setSelectedMethod("card")}
                >
                  <strong>CREDIT/DEBIT CARDS</strong>

                  <span>Visa, MasterCard, RuPay & More</span>
                </button>

                <button
                  type="button"
                  className={
                    selectedMethod === "paylater"
                      ? "payment-method active"
                      : "payment-method"
                  }
                  onClick={() => setSelectedMethod("paylater")}
                >
                  <strong>BUY NOW PAY LATER</strong>

                  <span>Interest Free Monthly Installments</span>
                </button>

                <button
                  type="button"
                  className={
                    selectedMethod === "netbanking"
                      ? "payment-method active"
                      : "payment-method"
                  }
                  onClick={() => setSelectedMethod("netbanking")}
                >
                  <strong>NETBANKING</strong>

                  <span>All Indian Banks</span>
                </button>

                <button
                  type="button"
                  className={
                    selectedMethod === "cod"
                      ? "payment-method active"
                      : "payment-method"
                  }
                  onClick={() => setSelectedMethod("cod")}
                >
                  <strong>PAY ON DELIVERY</strong>

                  <span>UPI / Card on doorstep</span>
                </button>
              </div>

              {/* CONTENT */}

              <div className="payment-method-content">
                {/* UPI PANEL */}
                {selectedMethod === "upi" && (
                  <div className="payment-content-panel">
                    <h3>PAY USING UPI</h3>
                    <p>Select your preferred UPI App or enter your UPI VPA ID</p>

                    <div className="upi-options-tabs">
                      <button
                        type="button"
                        className={`upi-tab-btn ${upiOption === "apps" ? "active" : ""}`}
                        onClick={() => setUpiOption("apps")}
                      >
                        UPI Apps
                      </button>
                      <button
                        type="button"
                        className={`upi-tab-btn ${upiOption === "vpa" ? "active" : ""}`}
                        onClick={() => setUpiOption("vpa")}
                      >
                        UPI ID / VPA
                      </button>
                    </div>

                    {upiOption === "apps" ? (
                      <div className="upi-apps-grid">
                        {[
                          { id: "gpay", name: "Google Pay", color: "#4285f4", logo: "GPay" },
                          { id: "phonepe", name: "PhonePe", color: "#5f259f", logo: "Pe" },
                          { id: "paytm", name: "Paytm", color: "#00b9f5", logo: "Paytm" },
                          { id: "bhim", name: "BHIM UPI", color: "#f26522", logo: "BHIM" },
                        ].map((app) => (
                          <div
                            key={app.id}
                            className={`upi-app-card ${selectedUpiApp === app.id ? "selected" : ""}`}
                            onClick={() => setSelectedUpiApp(app.id)}
                          >
                            <div className="upi-app-logo" style={{ color: app.color }}>
                              {app.logo}
                            </div>
                            <div className="upi-app-name">{app.name}</div>
                            <div className="upi-radio-dot">
                              {selectedUpiApp === app.id && <div className="inner-dot" />}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="vpa-input-container">
                        <label>Enter VPA / UPI ID</label>
                        <div className="vpa-input-box">
                          <input
                            type="text"
                            placeholder="e.g. mobile@upi or name@okhdfcbank"
                            value={vpaId}
                            onChange={(e) => setVpaId(e.target.value)}
                          />
                        </div>
                        <small>A payment request will be sent to your UPI app.</small>
                      </div>
                    )}

                    <button
                      type="button"
                      className="method-pay-btn"
                      onClick={startOnlinePayment}
                      disabled={creatingIntent}
                    >
                      {creatingIntent
                        ? "PREPARING..."
                        : `PAY ${formatPrice(totalAmount)}`}
                    </button>
                  </div>
                )}

                {/* CREDIT / DEBIT CARD PANEL */}
                {selectedMethod === "card" && (
                  <div className="payment-content-panel">
                    <h3>CREDIT / DEBIT CARD</h3>
                    <p>Visa, MasterCard, RuPay, Maestro &amp; American Express accepted</p>

                    <div className="card-logos-row">
                      <span className="card-badge visa">VISA</span>
                      <span className="card-badge mc">MasterCard</span>
                      <span className="card-badge rupay">RuPay</span>
                      <span className="card-badge amex">AMEX</span>
                    </div>

                    <div className="card-security-note">
                      🔒 Payments are 256-bit SSL encrypted &amp; PCI-DSS compliant.
                    </div>

                    <button
                      type="button"
                      className="method-pay-btn"
                      onClick={startOnlinePayment}
                      disabled={creatingIntent}
                    >
                      {creatingIntent
                        ? "PREPARING..."
                        : `ENTER CARD DETAILS & PAY ${formatPrice(totalAmount)}`}
                    </button>
                  </div>
                )}

                {/* BUY NOW PAY LATER PANEL */}
                {selectedMethod === "paylater" && (
                  <div className="payment-content-panel">
                    <h3>BUY NOW PAY LATER</h3>
                    <p>Get instant credit with zero interest &amp; pay later</p>

                    <div className="paylater-providers-list">
                      {[
                        { id: "simpl", name: "Simpl Pay Later", desc: "1-Click Checkout with 0% interest" },
                        { id: "lazypay", name: "LazyPay", desc: "Pay in 15 days or easy monthly EMIs" },
                        { id: "zest", name: "Axio / ZestMoney", desc: "Pay in 3 interest-free installments" },
                      ].map((provider) => (
                        <div
                          key={provider.id}
                          className={`paylater-provider-card ${selectedPayLater === provider.id ? "selected" : ""}`}
                          onClick={() => setSelectedPayLater(provider.id)}
                        >
                          <div className="provider-info">
                            <strong>{provider.name}</strong>
                            <span>{provider.desc}</span>
                          </div>
                          <div className="upi-radio-dot">
                            {selectedPayLater === provider.id && <div className="inner-dot" />}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="paylater-mobile-box">
                      <label>Enter Registered Mobile Number</label>
                      <input
                        type="tel"
                        maxLength={10}
                        placeholder="10 digit mobile number"
                        value={payLaterMobile}
                        onChange={(e) => setPayLaterMobile(e.target.value)}
                      />
                    </div>

                    <button
                      type="button"
                      className="method-pay-btn"
                      onClick={startOnlinePayment}
                      disabled={creatingIntent}
                    >
                      {creatingIntent
                        ? "PREPARING..."
                        : `PAY VIA PAY LATER ${formatPrice(totalAmount)}`}
                    </button>
                  </div>
                )}

                {/* NETBANKING PANEL */}
                {selectedMethod === "netbanking" && (
                  <div className="payment-content-panel">
                    <h3>NETBANKING</h3>
                    <p>Select your bank to proceed with netbanking</p>

                    <div className="bank-grid">
                      {[
                        { id: "hdfc", name: "HDFC Bank", cls: "hdfc" },
                        { id: "icici", name: "ICICI Bank", cls: "icici" },
                        { id: "sbi", name: "State Bank of India", cls: "sbi" },
                        { id: "axis", name: "Axis Bank", cls: "axis" },
                        { id: "kotak", name: "Kotak Bank", cls: "kotak" },
                        { id: "pnb", name: "Punjab National Bank", cls: "hdfc" },
                      ].map((bank) => (
                        <button
                          type="button"
                          key={bank.id}
                          className={`bank-item ${selectedBank === bank.id ? "selected" : ""}`}
                          onClick={() => setSelectedBank(bank.id)}
                        >
                          <div className={`bank-logo ${bank.cls}`}>
                            {bank.name.charAt(0)}
                          </div>
                          <span>{bank.name}</span>
                        </button>
                      ))}
                    </div>

                    <select
                      className="other-bank"
                      value={selectedBank}
                      onChange={(e) => setSelectedBank(e.target.value)}
                    >
                      <option value="">Select Other Indian Bank</option>
                      <option value="baroda">Bank of Baroda</option>
                      <option value="canara">Canara Bank</option>
                      <option value="union">Union Bank of India</option>
                      <option value="idbi">IDBI Bank</option>
                      <option value="yes">YES Bank</option>
                      <option value="indusind">IndusInd Bank</option>
                      <option value="federal">Federal Bank</option>
                    </select>

                    <div className="bank-note">
                      You will be redirected to your bank's secure netbanking portal.
                    </div>

                    <button
                      type="button"
                      className="method-pay-btn"
                      onClick={startOnlinePayment}
                      disabled={creatingIntent}
                    >
                      {creatingIntent
                        ? "PREPARING..."
                        : `PAY VIA NETBANKING ${formatPrice(totalAmount)}`}
                    </button>
                  </div>
                )}

                {/* PAY ON DELIVERY (COD) PANEL */}
                {selectedMethod === "cod" && (
                  <div className="payment-content-panel">
                    <h3>PAY ON DELIVERY</h3>

                    <p className="cod-message">
                      Pay when your order is delivered to your doorstep via Cash, UPI or Card.
                    </p>

                    <div className="cod-info">
                      <FiHome />

                      <div>
                        <strong>Cash / UPI / Card on Doorstep</strong>
                        <span>Pay comfortably at the time of delivery.</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="method-pay-btn"
                      onClick={handleCOD}
                      disabled={paymentLoading}
                    >
                      {paymentLoading
                        ? "PLACING ORDER..."
                        : `CONFIRM & PLACE ORDER ${formatPrice(totalAmount)}`}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* RIGHT */}

          <aside className="payment-right">
            <div className="payment-summary-sticky">
              {/* Delivery Details Card */}
              <div className="payment-delivery-card">
                <div className="payment-card-header-row">
                  <div className="payment-card-title-group">
                    <FiMapPin className="payment-card-icon" />
                    <h2>Delivery Details</h2>
                  </div>
                  <button
                    type="button"
                    className="payment-change-link"
                    onClick={() => navigate("/checkout/cart/delivery")}
                  >
                    Change
                  </button>
                </div>

                <div className="payment-delivery-divider" />

                <div className="payment-address-details">
                  <div className="payment-address-badge-row">
                    <span className="payment-address-type-badge">{addressType}</span>
                    {recipientName && <strong>{recipientName}</strong>}
                    {recipientPhone && <span className="payment-address-phone">• {recipientPhone}</span>}
                  </div>
                  <p className="payment-address-text">{formattedAddressText}</p>
                  <div className="payment-delivery-eta">
                    <FiTruck className="eta-truck-icon" />
                    <span>
                      Standard Delivery ({orderItems.length} {orderItems.length === 1 ? "item" : "items"})
                    </span>
                  </div>
                </div>
              </div>

              {/* Order Summary Card */}
              <div className="payment-order-card">
                <div className="payment-card-header-row">
                  <h2>Order Summary</h2>
                  <span className="payment-item-count-badge">
                    {orderItems.length} {orderItems.length === 1 ? "Item" : "Items"}
                  </span>
                </div>

                <div className="payment-order-divider" />

                <div className="payment-summary-row">
                  <span>Total MRP</span>
                  <strong>{formatPrice(totalMRP)}</strong>
                </div>

                {discount > 0 && (
                  <div className="payment-summary-row discount-row">
                    <span>Discount on MRP</span>
                    <strong className="payment-discount-val">-{formatPrice(discount)}</strong>
                  </div>
                )}

                {(() => {
                  const customFeeTotal = orderItems.reduce(
                    (sum, it) =>
                      sum +
                      (it?.customization?.isCustomized
                        ? Math.max(0, Number(it.customization.extraFee || 0))
                        : 0) *
                        Number(it.quantity || 1),
                    0,
                  );
                  return customFeeTotal > 0 ? (
                    <div className="payment-summary-row">
                      <span>Jersey Customisation</span>
                      <strong>+{formatPrice(customFeeTotal)}</strong>
                    </div>
                  ) : null;
                })()}

                {bundleDiscount > 0 && (
                  <div className="payment-summary-row discount-row">
                    <span>
                      Kit Bundle ({order?.appliedBundle?.title || "Bundle"})
                    </span>
                    <strong className="payment-discount-val">
                      -{formatPrice(bundleDiscount)}
                    </strong>
                  </div>
                )}

                {couponCode && couponDiscount > 0 && (
                  <div className="payment-summary-row coupon-row">
                    <span>Coupon ({couponCode})</span>
                    <strong className="payment-discount-val">-{formatPrice(couponDiscount)}</strong>
                  </div>
                )}

                {giftCardDiscount > 0 && (
                  <div className="payment-summary-row coupon-row">
                    <span>
                      Gift Card ({order?.giftCardCode || appliedGiftCard?.code})
                    </span>
                    <strong className="payment-discount-val">
                      -{formatPrice(giftCardDiscount)}
                    </strong>
                  </div>
                )}

                {walletUsed > 0 && (
                  <div className="payment-summary-row coupon-row">
                    <span>Decathlon Wallet</span>
                    <strong className="payment-discount-val">
                      -{formatPrice(walletUsed)}
                    </strong>
                  </div>
                )}

                <div className="payment-summary-row">
                  <span>Convenience fee</span>
                  <strong>
                    {deliveryCharge > 0 ? (
                      formatPrice(deliveryCharge)
                    ) : (
                      <span className="free-tag">FREE</span>
                    )}
                  </strong>
                </div>

                <div className="payment-order-divider" />

                <div className="payment-total-row">
                  <span>Total Payable</span>
                  <strong className="payment-total-amount">{formatPrice(totalAmount)}</strong>
                </div>

                {totalSavings > 0 && (
                  <div className="payment-save-pill">
                    <FiCheck className="save-check-icon" />
                    <span>You saved {formatPrice(totalSavings)} on this order!</span>
                  </div>
                )}

                {!orderId && (
                  <div
                    style={{
                      margin: "12px 0",
                      padding: "10px 12px",
                      borderRadius: "8px",
                      background: "#f8fafc",
                      border: "1px solid #e2e8f0",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "0.84rem",
                        fontWeight: 700,
                        color: "#0f172a",
                        marginBottom: "6px",
                      }}
                    >
                      Have a Decathlon Gift Card?
                    </div>
                    {appliedGiftCard ? (
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "8px",
                          fontSize: "0.84rem",
                          color: "#15803d",
                        }}
                      >
                        <span>
                          <strong>{appliedGiftCard.code}</strong> applied (-
                          {formatPrice(giftCardDiscount)})
                        </span>
                        <button
                          type="button"
                          onClick={handleRemoveGiftCard}
                          style={{
                            background: "none",
                            border: "none",
                            color: "#dc2626",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <form
                        onSubmit={handleApplyGiftCard}
                        style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}
                      >
                        <input
                          ref={giftCardInputRef}
                          type="text"
                          placeholder="DCLG-XXXX-XXXX-XXXX"
                          value={giftCardCodeInput}
                          onChange={(e) => setGiftCardCodeInput(e.target.value)}
                          style={{
                            flex: "1 1 130px",
                            padding: "6px 8px",
                            borderRadius: "6px",
                            border: "1px solid #cbd5e1",
                            fontSize: "0.82rem",
                          }}
                        />
                        <input
                          type="password"
                          maxLength={4}
                          placeholder="PIN"
                          value={giftCardPinInput}
                          onChange={(e) => setGiftCardPinInput(e.target.value)}
                          style={{
                            width: "56px",
                            padding: "6px 8px",
                            borderRadius: "6px",
                            border: "1px solid #cbd5e1",
                            fontSize: "0.82rem",
                          }}
                        />
                        <button
                          type="submit"
                          disabled={applyingGiftCard}
                          style={{
                            background: "#0082c3",
                            color: "#fff",
                            border: "none",
                            borderRadius: "6px",
                            padding: "6px 10px",
                            fontSize: "0.82rem",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          {applyingGiftCard ? "..." : "Apply"}
                        </button>
                      </form>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  className="payment-sidebar-pay-btn"
                  onClick={
                    totalAmount === 0 && (appliedGiftCard || walletUsed > 0)
                      ? handleGiftCardFullPayment
                      : selectedMethod === "cod"
                      ? handleCOD
                      : startOnlinePayment
                  }
                  disabled={creatingIntent || paymentLoading}
                >
                  {creatingIntent || paymentLoading
                    ? "Processing..."
                    : totalAmount === 0 && (appliedGiftCard || walletUsed > 0)
                    ? walletUsed > 0 && !appliedGiftCard
                      ? "Confirm & Pay with Wallet (₹0)"
                      : "Confirm & Pay with Gift Card / Wallet (₹0)"
                    : selectedMethod === "cod"
                    ? `Confirm & Place Order ${formatPrice(totalAmount)}`
                    : `Proceed to Pay ${formatPrice(totalAmount)}`}
                </button>
              </div>

              {/* Sporty Rewards */}
              <div className="payment-reward-box">
                <div className="payment-reward-icon">
                  <FiAward />
                </div>

                <div className="payment-reward-text">
                  <strong>Decathlon Wallet: {formatPrice(rewardBalance)}</strong>
                  <span>Available Balance: {formatPrice(rewardBalance)}</span>
                </div>

                <button
                  type="button"
                  className={rewardEnabled ? "payment-toggle active" : "payment-toggle"}
                  disabled={rewardBalance <= 0}
                  onClick={() =>
                    setRewardEnabled((prev) => {
                      const next = !prev;
                      sessionStorage.setItem("use_wallet", String(next));
                      return next;
                    })
                  }
                  aria-label="Toggle Sporty Rewards"
                >
                  <span />
                </button>
              </div>

              {/* Loyalty Points Redemption at Checkout */}
              {!orderId && (
                <div
                  style={{
                    marginTop: "12px",
                    padding: "12px 14px",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                    background: "#f8fafc",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "6px",
                    }}
                  >
                    <strong style={{ fontSize: "13.5px", color: "#0f172a" }}>
                      Loyalty Points: {loyaltyPoints.toLocaleString("en-IN")} Pts
                    </strong>
                    <span style={{ fontSize: "11.5px", color: "#64748b" }}>
                      100 Pts = {formatPrice(100 * loyaltyConversionRate)}
                    </span>
                  </div>

                  {loyaltyPoints >= minRedeemPoints ? (
                    <div
                      style={{
                        display: "flex",
                        gap: "8px",
                        alignItems: "center",
                        marginTop: "8px",
                      }}
                    >
                      <select
                        value={selectedRedeemPoints}
                        onChange={(e) =>
                          setSelectedRedeemPoints(Number(e.target.value))
                        }
                        disabled={redeemingPoints}
                        style={{
                          flex: 1,
                          padding: "7px 8px",
                          borderRadius: "6px",
                          border: "1px solid #cbd5e1",
                          fontSize: "12.5px",
                          background: "#ffffff",
                          color: "#0f172a",
                        }}
                      >
                        {(() => {
                          const maxRedeemable =
                            Math.floor(loyaltyPoints / 100) * 100;
                          const opts = [];
                          for (
                            let p = minRedeemPoints;
                            p <= Math.min(maxRedeemable, 2000);
                            p += 100
                          ) {
                            opts.push(p);
                          }
                          if (maxRedeemable > 2000) {
                            opts.push(maxRedeemable);
                          }
                          return opts.map((pts) => (
                            <option key={pts} value={pts}>
                              {pts} Pts (
                              {formatPrice(pts * loyaltyConversionRate)})
                            </option>
                          ));
                        })()}
                      </select>
                      <button
                        type="button"
                        onClick={handleRedeemLoyaltyAtCheckout}
                        disabled={redeemingPoints}
                        style={{
                          background: "#0082c3",
                          color: "#ffffff",
                          border: "none",
                          borderRadius: "6px",
                          padding: "7px 12px",
                          fontSize: "12.5px",
                          fontWeight: 600,
                          cursor: redeemingPoints ? "not-allowed" : "pointer",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {redeemingPoints ? "Redeeming..." : "Redeem & Apply"}
                      </button>
                    </div>
                  ) : (
                    <p
                      style={{
                        margin: "4px 0 0",
                        fontSize: "12px",
                        color: "#64748b",
                      }}
                    >
                      Earn {minRedeemPoints - loyaltyPoints} more pts to unlock{" "}
                      {formatPrice(minRedeemPoints * loyaltyConversionRate)}{" "}
                      wallet redemption.
                    </p>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>
      </main>

      {/* =====================================================
          STRIPE PAYMENT MODAL
      ===================================================== */}

      {showStripe && clientSecret && stripePromise && (
        <Elements
          key={`${order._id}-${clientSecret}`}
          stripe={stripePromise}
          options={{
            clientSecret,

            appearance: {
              theme: "stripe",

              variables: {
                colorPrimary: "#3544c4",

                colorText: "#222222",

                colorBackground: "#ffffff",

                borderRadius: "4px",

                fontFamily: "Arial, Helvetica, sans-serif",
              },
            },
          }}
        >
          <StripePaymentForm
            order={{ ...order, totalAmount }}
            clientSecret={clientSecret}
            selectedMethod={selectedMethod}
            selectedUpiApp={selectedUpiApp}
            vpaId={vpaId}
            upiOption={upiOption}
            appliedGiftCard={appliedGiftCard}
            rewardEnabled={rewardEnabled}
            onClose={() => {
              setShowStripe(false);
              setClientSecret("");
            }}
            onSuccess={handlePaymentSuccess}
          />
        </Elements>
      )}

      {showAltModal &&
        order &&
        (selectedMethod === "netbanking" || selectedMethod === "paylater") && (
          <AlternativePaymentModal
            order={{ ...order, totalAmount }}
            selectedMethod={selectedMethod}
            selectedBank={selectedBank}
            selectedPayLater={selectedPayLater}
            payLaterMobile={payLaterMobile}
            appliedGiftCard={appliedGiftCard}
            rewardEnabled={rewardEnabled}
            onClose={() => setShowAltModal(false)}
            onSuccess={handlePaymentSuccess}
          />
        )}
    </>
  );
};

export default Payment;

