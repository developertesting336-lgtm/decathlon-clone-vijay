import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FiLayers, FiPlus, FiShoppingBag } from "react-icons/fi";
import toast from "react-hot-toast";
import api from "../api/axios";
import Navbar from "../components/Navbar";
import Footer from "../components/pageSections/Footer/Footer";
import LoadingSpinner from "../components/common/LoadingSpinner";
import { addToGuestCart } from "../utils/guestCart";
import "../styles/KitBundles.css";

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

const getUnitPrice = (p) =>
  Number(p?.discountPrice) > 0 ? Number(p.discountPrice) : Number(p?.price || 0);

const KitBundles = () => {
  const navigate = useNavigate();
  const [bundles, setBundles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedSport, setSelectedSport] = useState("All");
  const [selectedLeague, setSelectedLeague] = useState("All");
  const [sizeSelections, setSizeSelections] = useState({});
  const [addingId, setAddingId] = useState(null);

  useEffect(() => {
    document.title = "Complete the Kit Bundles | Decathlon";
    api
      .get("/bundles")
      .then((res) => {
        const list = res.data?.bundles || [];
        setBundles(list);

        const defaults = {};
        list.forEach((b) => {
          (b.items || []).forEach((it) => {
            const p = it.product;
            if (!p?._id) return;
            const sizes = Array.isArray(p.size) ? p.size.filter(Boolean) : [];
            defaults[`${b._id}:${p._id}`] = sizes[0] || "";
          });
        });
        setSizeSelections(defaults);
      })
      .catch(() => setBundles([]))
      .finally(() => setLoading(false));
  }, []);

  const sports = useMemo(() => {
    const set = new Set(bundles.map((b) => b.sport?.trim()).filter(Boolean));
    return ["All", ...Array.from(set).sort()];
  }, [bundles]);

  const leagues = useMemo(() => {
    const set = new Set(bundles.map((b) => b.league?.trim()).filter(Boolean));
    return ["All", ...Array.from(set).sort()];
  }, [bundles]);

  const filteredBundles = useMemo(() => {
    return bundles.filter((b) => {
      if (
        selectedSport !== "All" &&
        (b.sport || "").trim().toLowerCase() !== selectedSport.toLowerCase()
      ) {
        return false;
      }
      if (
        selectedLeague !== "All" &&
        (b.league || "").trim().toLowerCase() !== selectedLeague.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [bundles, selectedSport, selectedLeague]);

  const handleAddKit = async (bundle) => {
    const validItems = (bundle.items || []).filter((it) => it.product?._id);
    if (validItems.length === 0) return;

    for (const it of validItems) {
      const p = it.product;
      if (Number(p.stock || 0) <= 0) {
        toast.error(`${p.name} is currently out of stock`);
        return;
      }
    }

    const token = localStorage.getItem("token");
    if (!token) {
      for (const it of validItems) {
        const p = it.product;
        const chosenSize = sizeSelections[`${bundle._id}:${p._id}`] || "";
        const res = addToGuestCart(
          p,
          chosenSize,
          Array.isArray(p.color) && p.color.length > 0 ? p.color[0] : "",
          Math.max(1, Number(it.defaultQuantity || 1)),
        );
        if (!res.success) {
          toast.error(res.message);
          return;
        }
      }
      toast.success(`${bundle.title} added to cart!`);
      return;
    }

    try {
      setAddingId(bundle._id);
      await api.post("/cart/bundle", {
        bundleId: bundle._id,
        selections: validItems.map((it) => ({
          productId: it.product._id,
          size: sizeSelections[`${bundle._id}:${it.product._id}`] || "",
          quantity: Math.max(1, Number(it.defaultQuantity || 1)),
        })),
      });
      window.dispatchEvent(new Event("cartUpdated"));
      toast.success(`${bundle.title} added to cart!`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to add kit to cart");
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="kits-page">
      <Navbar />

      <div className="kits-hero">
        <div className="kits-hero-inner">
          <div className="kits-breadcrumb">
            <span onClick={() => navigate("/")}>Home</span>
            <b>›</b>
            <span>Complete the Kit</span>
          </div>
          <h1>
            <FiLayers /> Complete the Kit Bundles
          </h1>
          <p>
            Save more when you gear up with curated matchday &amp; training kits.
          </p>
        </div>
      </div>

      <div className="kits-container">
        {(sports.length > 1 || leagues.length > 1) && (
          <div className="kits-filter-bar">
            {sports.length > 1 && (
              <div className="kits-filter-group">
                <span>Sport:</span>
                {sports.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    className={selectedSport === sp ? "active" : ""}
                    onClick={() => setSelectedSport(sp)}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            )}

            {leagues.length > 1 && (
              <div className="kits-filter-group">
                <span>League:</span>
                {leagues.map((lg) => (
                  <button
                    key={lg}
                    type="button"
                    className={selectedLeague === lg ? "active" : ""}
                    onClick={() => setSelectedLeague(lg)}
                  >
                    {lg}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {loading ? (
          <LoadingSpinner message="Loading kit bundles..." minHeight="40vh" />
        ) : filteredBundles.length === 0 ? (
          <div className="kits-empty">
            No active kit bundles found matching your selection.
          </div>
        ) : (
          <div className="kits-list">
            {filteredBundles.map((bundle) => {
              const items = (bundle.items || []).filter((it) => it.product?._id);
              const itemsTotal = items.reduce(
                (sum, it) =>
                  sum +
                  getUnitPrice(it.product) *
                    Math.max(1, Number(it.defaultQuantity || 1)),
                0,
              );
              const savings =
                bundle.discountType === "flat"
                  ? Math.min(itemsTotal, Number(bundle.discountValue || 0))
                  : Math.round(
                      ((itemsTotal * Number(bundle.discountValue || 0)) / 100) *
                        100,
                    ) / 100;
              const kitPrice = Math.max(0, Math.round((itemsTotal - savings) * 100) / 100);

              return (
                <div className="kits-bundle-card" key={bundle._id}>
                  <div className="kits-bundle-head">
                    <div>
                      <h2>{bundle.title}</h2>
                      <div className="kits-bundle-badges">
                        {bundle.sport && <span>{bundle.sport}</span>}
                        {bundle.league && <span>{bundle.league}</span>}
                        {bundle.team && <span>{bundle.team}</span>}
                      </div>
                      {bundle.description && (
                        <p className="kits-bundle-desc">{bundle.description}</p>
                      )}
                    </div>

                    <div className="kits-bundle-saving-tag">
                      {bundle.discountType === "flat"
                        ? `Save ₹${Number(bundle.discountValue || 0).toLocaleString("en-IN")}`
                        : `Save ${bundle.discountValue}%`}
                    </div>
                  </div>

                  <div className="kits-bundle-items">
                    {items.map((it, idx) => {
                      const p = it.product;
                      const sizes = Array.isArray(p.size)
                        ? p.size.filter(Boolean)
                        : [];
                      const key = `${bundle._id}:${p._id}`;

                      return (
                        <React.Fragment key={p._id}>
                          {idx > 0 && (
                            <div className="kits-plus-circle">
                              <FiPlus />
                            </div>
                          )}
                          <div className="kits-item-mini">
                            {it.roleLabel && (
                              <span className="kits-role-chip">{it.roleLabel}</span>
                            )}
                            <Link to={`/product/${p._id}`}>
                              <img src={getImageUrl(p.images?.[0])} alt={p.name} />
                            </Link>
                            <Link to={`/product/${p._id}`} className="kits-item-title">
                              {p.name}
                            </Link>
                            <strong>
                              ₹{getUnitPrice(p).toLocaleString("en-IN")}
                            </strong>
                            {sizes.length > 0 && (
                              <select
                                value={sizeSelections[key] || ""}
                                onChange={(e) =>
                                  setSizeSelections((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                              >
                                {sizes.map((sz) => (
                                  <option key={sz} value={sz}>
                                    Size: {sz}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </React.Fragment>
                      );
                    })}
                  </div>

                  <div className="kits-bundle-footer">
                    <div className="kits-price-summary">
                      <span className="kits-mrp-strike">
                        Items Total: ₹{itemsTotal.toLocaleString("en-IN")}
                      </span>
                      <span className="kits-save-green">
                        Kit Savings: -₹{savings.toLocaleString("en-IN")}
                      </span>
                      <strong className="kits-final-price">
                        Kit Price: ₹{kitPrice.toLocaleString("en-IN")}
                      </strong>
                    </div>

                    <button
                      type="button"
                      className="kits-add-btn"
                      disabled={addingId === bundle._id}
                      onClick={() => handleAddKit(bundle)}
                    >
                      <FiShoppingBag />
                      {addingId === bundle._id
                        ? "Adding Kit..."
                        : "Add Complete Kit to Cart"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Footer />
    </div>
  );
};

export default KitBundles;
