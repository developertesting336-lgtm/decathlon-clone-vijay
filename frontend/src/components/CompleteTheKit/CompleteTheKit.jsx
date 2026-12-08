import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FiCheck, FiLayers, FiPlus, FiShoppingBag } from "react-icons/fi";
import toast from "react-hot-toast";
import api from "../../api/axios";
import { addToGuestCart } from "../../utils/guestCart";
import "./CompleteTheKit.css";

const getImageUrl = (image) => {
  if (!image) return "https://via.placeholder.com/160x160?text=Kit+Item";
  if (
    typeof image === "string" &&
    (image.startsWith("http://") || image.startsWith("https://"))
  ) {
    return image;
  }
  const apiBaseUrl = api.defaults.baseURL || "";
  const backendUrl = apiBaseUrl.replace(/\/api\/?$/, "");
  if (typeof image === "string") {
    if (image.startsWith("/uploads/")) return `${backendUrl}${image}`;
    if (image.startsWith("uploads/")) return `${backendUrl}/${image}`;
    return `${backendUrl}${image.startsWith("/") ? "" : "/"}${image}`;
  }
  return "https://via.placeholder.com/160x160?text=Kit+Item";
};

const getUnitPrice = (product) => {
  if (!product) return 0;
  return Number(product.discountPrice) > 0
    ? Number(product.discountPrice)
    : Number(product.price || 0);
};

const CompleteTheKit = ({ productId, currentProductSize = "" }) => {
  const [bundles, setBundles] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedMap, setSelectedMap] = useState({});
  const [sizeMap, setSizeMap] = useState({});
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!productId) return;
    let cancelled = false;
    api
      .get(`/bundles/for-product/${encodeURIComponent(productId)}`)
      .then((res) => {
        if (cancelled) return;
        const list = res.data?.bundles || [];
        setBundles(list);
        setActiveIndex(0);
      })
      .catch(() => {
        if (!cancelled) setBundles([]);
      });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  const activeBundle = bundles[activeIndex] || null;

  // Initialize item selections and default sizes when activeBundle changes
  useEffect(() => {
    if (!activeBundle) return;
    const nextSelected = {};
    const nextSizes = {};
    (activeBundle.items || []).forEach((it) => {
      const p = it.product;
      if (!p?._id) return;
      nextSelected[p._id] = true;
      const sizes = Array.isArray(p.size) ? p.size.filter(Boolean) : [];
      if (sizes.length > 0) {
        if (String(p._id) === String(productId) && currentProductSize && sizes.includes(currentProductSize)) {
          nextSizes[p._id] = currentProductSize;
        } else {
          nextSizes[p._id] = sizes[0];
        }
      } else {
        nextSizes[p._id] = "";
      }
    });
    setSelectedMap(nextSelected);
    setSizeMap(nextSizes);
  }, [activeBundle, productId, currentProductSize]);

  const pricing = useMemo(() => {
    if (!activeBundle) {
      return { itemsTotal: 0, savings: 0, finalTotal: 0, qualifies: false, selectedItems: [] };
    }

    const bundleItems = activeBundle.items || [];
    const selectedItems = bundleItems.filter(
      (it) => it.product?._id && selectedMap[it.product._id],
    );

    const itemsTotal = selectedItems.reduce(
      (sum, it) =>
        sum + getUnitPrice(it.product) * Math.max(1, Number(it.defaultQuantity || 1)),
      0,
    );

    const allRequiredSelected = bundleItems.every(
      (it) => it.isRequired === false || (it.product?._id && selectedMap[it.product._id]),
    );
    const minNeeded = Math.max(2, Number(activeBundle.minItemsForDiscount || 2));
    const qualifies = allRequiredSelected && selectedItems.length >= minNeeded;

    let savings = 0;
    if (qualifies && itemsTotal > 0) {
      if (activeBundle.discountType === "flat") {
        savings = Math.min(itemsTotal, Math.max(0, Number(activeBundle.discountValue || 0)));
      } else {
        const pct = Math.min(80, Math.max(0, Number(activeBundle.discountValue || 0)));
        savings = Math.round(((itemsTotal * pct) / 100) * 100) / 100;
      }
    }

    const finalTotal = Math.max(0, Math.round((itemsTotal - savings) * 100) / 100);
    return { itemsTotal, savings, finalTotal, qualifies, selectedItems };
  }, [activeBundle, selectedMap]);

  if (!activeBundle || (activeBundle.items || []).length < 2) {
    return null;
  }

  const handleToggleItem = (item) => {
    if (item.isRequired !== false) return;
    const pId = item.product?._id;
    if (!pId) return;
    setSelectedMap((prev) => ({ ...prev, [pId]: !prev[pId] }));
  };

  const handleAddKitToCart = async () => {
    const selected = pricing.selectedItems;
    if (selected.length === 0) {
      toast.error("Please select at least one kit item");
      return;
    }

    for (const it of selected) {
      const p = it.product;
      if (Number(p.stock || 0) <= 0) {
        toast.error(`${p.name} is currently out of stock`);
        return;
      }
      const sizes = Array.isArray(p.size) ? p.size.filter(Boolean) : [];
      if (sizes.length > 0 && !sizeMap[p._id]) {
        toast.error(`Please select a size for ${p.name}`);
        return;
      }
    }

    const token = localStorage.getItem("token");
    if (!token) {
      for (const it of selected) {
        const p = it.product;
        const res = addToGuestCart(
          p,
          sizeMap[p._id] || "",
          Array.isArray(p.color) && p.color.length > 0 ? p.color[0] : "",
          Math.max(1, Number(it.defaultQuantity || 1)),
        );
        if (!res.success) {
          toast.error(res.message);
          return;
        }
      }
      toast.success(`Added ${selected.length} kit items to cart!`);
      return;
    }

    try {
      setAdding(true);
      await api.post("/cart/bundle", {
        bundleId: activeBundle._id,
        selections: selected.map((it) => ({
          productId: it.product._id,
          size: sizeMap[it.product._id] || "",
          quantity: Math.max(1, Number(it.defaultQuantity || 1)),
        })),
      });
      window.dispatchEvent(new Event("cartUpdated"));
      toast.success(`${activeBundle.title} added to cart!`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to add kit to cart");
    } finally {
      setAdding(false);
    }
  };

  return (
    <section className="complete-kit-section">
      <div className="complete-kit-header">
        <div className="complete-kit-title-wrap">
          <span className="complete-kit-eyebrow">
            <FiLayers /> COMPLETE THE KIT
          </span>
          <h2>{activeBundle.title}</h2>
          {activeBundle.description && <p>{activeBundle.description}</p>}
        </div>

        <div className="complete-kit-offer-pill">
          {activeBundle.discountType === "flat"
            ? `Save ₹${Number(activeBundle.discountValue || 0).toLocaleString("en-IN")}`
            : `Save ${activeBundle.discountValue}%`}{" "}
          on the kit
        </div>
      </div>

      {bundles.length > 1 && (
        <div className="complete-kit-tabs">
          {bundles.map((b, idx) => (
            <button
              key={b._id}
              type="button"
              className={`complete-kit-tab ${idx === activeIndex ? "active" : ""}`}
              onClick={() => setActiveIndex(idx)}
            >
              {b.title}
            </button>
          ))}
        </div>
      )}

      <div className="complete-kit-body">
        <div className="complete-kit-items-row">
          {(activeBundle.items || []).map((it, idx) => {
            const p = it.product;
            if (!p) return null;
            const checked = Boolean(selectedMap[p._id]);
            const sizes = Array.isArray(p.size) ? p.size.filter(Boolean) : [];
            const unitPrice = getUnitPrice(p);
            const outOfStock = Number(p.stock || 0) <= 0;

            return (
              <React.Fragment key={p._id}>
                {idx > 0 && (
                  <div className="complete-kit-plus">
                    <FiPlus />
                  </div>
                )}

                <div
                  className={`complete-kit-card ${checked ? "selected" : "unselected"}`}
                >
                  <div className="complete-kit-card-top">
                    <button
                      type="button"
                      className={`complete-kit-check ${checked ? "checked" : ""}`}
                      disabled={it.isRequired !== false}
                      onClick={() => handleToggleItem(it)}
                      title={
                        it.isRequired !== false
                          ? "Required item in this kit"
                          : "Toggle item"
                      }
                    >
                      {checked && <FiCheck size={12} />}
                    </button>
                    {it.roleLabel && (
                      <span className="complete-kit-role">{it.roleLabel}</span>
                    )}
                    {it.isRequired !== false && (
                      <span className="complete-kit-req">Required</span>
                    )}
                  </div>

                  <Link to={`/product/${p._id}`} className="complete-kit-img-wrap">
                    <img
                      src={getImageUrl(p.images?.[0])}
                      alt={p.name}
                      loading="lazy"
                    />
                  </Link>

                  <Link to={`/product/${p._id}`} className="complete-kit-item-name">
                    {p.name}
                  </Link>

                  <div className="complete-kit-item-price">
                    ₹{unitPrice.toLocaleString("en-IN")}
                    {Number(p.discountPrice) > 0 && Number(p.price) > unitPrice && (
                      <span className="complete-kit-mrp">
                        ₹{Number(p.price).toLocaleString("en-IN")}
                      </span>
                    )}
                  </div>

                  {sizes.length > 0 && (
                    <select
                      className="complete-kit-size-select"
                      value={sizeMap[p._id] || ""}
                      disabled={!checked || outOfStock}
                      onChange={(e) =>
                        setSizeMap((prev) => ({ ...prev, [p._id]: e.target.value }))
                      }
                    >
                      {sizes.map((sz) => (
                        <option key={sz} value={sz}>
                          Size: {sz}
                        </option>
                      ))}
                    </select>
                  )}

                  {outOfStock && (
                    <span className="complete-kit-oos">Out of Stock</span>
                  )}
                </div>
              </React.Fragment>
            );
          })}
        </div>

        <div className="complete-kit-summary">
          <div className="complete-kit-summary-row">
            <span>Items Total ({pricing.selectedItems.length})</span>
            <strong>₹{pricing.itemsTotal.toLocaleString("en-IN")}</strong>
          </div>

          {pricing.qualifies ? (
            <div className="complete-kit-summary-row savings">
              <span>Kit Bundle Savings</span>
              <strong>-₹{pricing.savings.toLocaleString("en-IN")}</strong>
            </div>
          ) : (
            <div className="complete-kit-hint">
              Select at least {activeBundle.minItemsForDiscount || 2} items to unlock kit savings.
            </div>
          )}

          <div className="complete-kit-summary-total">
            <span>Kit Price</span>
            <strong>₹{pricing.finalTotal.toLocaleString("en-IN")}</strong>
          </div>

          <button
            type="button"
            className="complete-kit-cta"
            disabled={adding || pricing.selectedItems.length === 0}
            onClick={handleAddKitToCart}
          >
            <FiShoppingBag />
            {adding ? "Adding Kit..." : "Add Complete Kit to Cart"}
          </button>
        </div>
      </div>
    </section>
  );
};

export default CompleteTheKit;
