import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  FiArrowLeft,
  FiChevronDown,
  FiChevronUp,
  FiHeart,
  FiStar,
} from "react-icons/fi";
import Navbar from "../components/Navbar";
import CategoryNav from "../components/pageSections/CategoryNav/CategoryNav";
import Footer from "../components/pageSections/Footer/Footer";
import LoadingSpinner from "../components/common/LoadingSpinner";
import api, { useWishlist } from "../api/axios";
import "../styles/SportLanding.css";

const resolveImageUrl = (image) => {
  if (!image) return "";
  if (image.startsWith("http")) return image;
  const base = (api.defaults.baseURL || "").replace(/\/api\/?$/, "");
  return `${base}/${image.replace(/^\/+/, "")}`;
};

const SportLanding = () => {
  const { slug } = useParams();
  const { isWishlisted, handleToggle } = useWishlist();

  const [sportData, setSportData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);

  const [selectedGender, setSelectedGender] = useState("All");
  const [selectedBrand, setSelectedBrand] = useState("All");
  const [selectedSubcategory, setSelectedSubcategory] = useState("All");
  const [selectedSkill, setSelectedSkill] = useState("");
  const [sortBy, setSortBy] = useState("popular");
  const [openGuideIdx, setOpenGuideIdx] = useState(0);

  useEffect(() => {
    const loadSport = async () => {
      try {
        setLoading(true);
        setError("");
        const res = await api.get(`/sports/${encodeURIComponent(slug)}`);
        setSportData(res.data);
      } catch (err) {
        setError(
          err.response?.data?.message || "Sport landing page not found"
        );
      } finally {
        setLoading(false);
      }
    };
    loadSport();
  }, [slug]);

  useEffect(() => {
    const sportName = sportData?.sport?.name;
    if (!sportName) return;

    const loadProducts = async () => {
      try {
        setProductsLoading(true);
        const params = new URLSearchParams();
        params.set("sport", sportName);
        params.set("limit", "40");
        if (selectedGender !== "All") params.set("gender", selectedGender);
        if (selectedBrand !== "All") params.set("brand", selectedBrand);
        if (selectedSubcategory !== "All")
          params.set("subcategory", selectedSubcategory);
        if (sortBy === "price-asc") {
          params.set("sort", "price");
          params.set("order", "asc");
        } else if (sortBy === "price-desc") {
          params.set("sort", "price");
          params.set("order", "desc");
        } else if (sortBy === "rating") {
          params.set("sort", "averageRating");
          params.set("order", "desc");
        } else if (sortBy === "newest") {
          params.set("sort", "createdAt");
          params.set("order", "desc");
        }

        const res = await api.get(
          `/sports/${encodeURIComponent(slug)}/products?${params.toString()}`
        );
        setProducts(res.data?.products || []);
      } catch (err) {
        console.error("Failed to load sport products:", err);
        setProducts([]);
      } finally {
        setProductsLoading(false);
      }
    };

    loadProducts();
  }, [
    slug,
    sportData?.sport?.name,
    selectedGender,
    selectedBrand,
    selectedSubcategory,
    sortBy,
  ]);

  if (loading) {
    return (
      <div className="sport-landing-page">
        <Navbar />
        <CategoryNav />
        <LoadingSpinner />
        <Footer />
      </div>
    );
  }

  if (error || !sportData?.sport) {
    return (
      <div className="sport-landing-page">
        <Navbar />
        <CategoryNav />
        <div className="sport-landing-error">
          <h2>{error || "Sport not found"}</h2>
          <Link to="/sports" className="sport-back-link">
            <FiArrowLeft /> Browse all sports
          </Link>
        </div>
        <Footer />
      </div>
    );
  }

  const { sport, productCount = 0, facets = {}, bundles = [] } = sportData;
  const heroBg = sport.bannerImage || sport.heroImage;
  const genders = ["All", ...(facets.genders || [])];
  const brands = ["All", ...(facets.brands || [])];
  const subcategories = ["All", ...(facets.subcategories || [])];

  return (
    <div className="sport-landing-page">
      <Navbar />
      <CategoryNav />

      {/* HERO BANNER */}
      <header
        className="sport-hero"
        style={{
          backgroundColor: sport.accentColor || "#3643ba",
          backgroundImage: heroBg
            ? `linear-gradient(95deg, rgba(15,23,42,0.82) 0%, rgba(15,23,42,0.45) 60%, rgba(15,23,42,0.2) 100%), url(${resolveImageUrl(heroBg)})`
            : undefined,
        }}
      >
        <div className="sport-hero-inner">
          <Link to="/sports" className="sport-breadcrumb">
            <FiArrowLeft /> All Sports
          </Link>
          <div className="sport-hero-badge">{productCount} Products</div>
          <h1>{sport.name}</h1>
          {sport.tagline && <p className="sport-hero-tagline">{sport.tagline}</p>}
          {sport.description && (
            <p className="sport-hero-desc">{sport.description}</p>
          )}
          <a href="#sport-catalog" className="sport-hero-cta">
            Shop {sport.name} Gear
          </a>
        </div>
      </header>

      <main className="sport-landing-container">
        {/* SKILL LEVEL SELECTOR */}
        {Array.isArray(sport.skillLevels) && sport.skillLevels.length > 0 && (
          <section className="sport-section">
            <h2 className="sport-section-title">Shop by Skill Level</h2>
            <div className="sport-skill-grid">
              {sport.skillLevels.map((lvl) => {
                const active = selectedSkill === lvl.label;
                return (
                  <button
                    key={lvl.label}
                    type="button"
                    className={`sport-skill-card ${active ? "active" : ""}`}
                    onClick={() => setSelectedSkill(active ? "" : lvl.label)}
                  >
                    <strong>{lvl.label}</strong>
                    <span>{lvl.description}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* FILTERABLE PRODUCT CATALOG */}
        <section id="sport-catalog" className="sport-section">
          <div className="sport-catalog-header">
            <h2 className="sport-section-title">
              {sport.name} Equipment & Apparel ({products.length})
            </h2>

            <div className="sport-catalog-controls">
              {brands.length > 1 && (
                <select
                  value={selectedBrand}
                  onChange={(e) => setSelectedBrand(e.target.value)}
                  aria-label="Filter by brand"
                >
                  {brands.map((b) => (
                    <option key={b} value={b}>
                      {b === "All" ? "All Brands" : b}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort products"
              >
                <option value="popular">Popular</option>
                <option value="rating">Top Rated</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="newest">Newest</option>
              </select>
            </div>
          </div>

          <div className="sport-filter-pills">
            {genders.length > 1 &&
              genders.map((g) => (
                <button
                  key={`g-${g}`}
                  type="button"
                  className={`sport-pill ${selectedGender === g ? "active" : ""}`}
                  onClick={() => setSelectedGender(g)}
                >
                  {g === "All" ? "All Genders" : g}
                </button>
              ))}

            {subcategories.length > 1 &&
              subcategories.map((sub) => (
                <button
                  key={`s-${sub}`}
                  type="button"
                  className={`sport-pill ${
                    selectedSubcategory === sub ? "active" : ""
                  }`}
                  onClick={() => setSelectedSubcategory(sub)}
                >
                  {sub === "All" ? "All Gear Types" : sub}
                </button>
              ))}
          </div>

          {productsLoading ? (
            <LoadingSpinner />
          ) : products.length === 0 ? (
            <div className="sport-empty-box">
              No {sport.name} products matched the selected filters.
            </div>
          ) : (
            <div className="sport-products-grid">
              {products.map((product) => {
                const effectivePrice =
                  Number(product.discountPrice || 0) > 0
                    ? Number(product.discountPrice)
                    : Number(product.price || 0);
                const wishlisted = isWishlisted(product._id);

                return (
                  <div key={product._id} className="sport-product-card">
                    <button
                      type="button"
                      className={`sport-wish-btn ${wishlisted ? "active" : ""}`}
                      onClick={() => handleToggle(product._id)}
                      aria-label="Toggle wishlist"
                    >
                      <FiHeart />
                    </button>

                    <Link
                      to={`/product/${product._id}`}
                      className="sport-product-link"
                    >
                      <div className="sport-product-img">
                        {product.images?.[0] ? (
                          <img
                            src={resolveImageUrl(product.images[0])}
                            alt={product.name}
                            loading="lazy"
                          />
                        ) : (
                          <span>No image</span>
                        )}
                      </div>

                      <div className="sport-product-info">
                        <span className="sport-product-brand">
                          {product.brand || "Decathlon"}
                        </span>
                        <h3>{product.name}</h3>
                        <div className="sport-product-meta">
                          <span className="sport-product-price">
                            ₹{effectivePrice.toLocaleString("en-IN")}
                          </span>
                          {Number(product.discountPrice || 0) > 0 && (
                            <span className="sport-product-mrp">
                              ₹{Number(product.price).toLocaleString("en-IN")}
                            </span>
                          )}
                          {Number(product.averageRating || 0) > 0 && (
                            <span className="sport-product-rating">
                              <FiStar /> {Number(product.averageRating).toFixed(1)}
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* BUNDLES */}
        {Array.isArray(bundles) && bundles.length > 0 && (
          <section className="sport-section">
            <h2 className="sport-section-title">Complete Your {sport.name} Kit</h2>
            <div className="sport-bundles-grid">
              {bundles.map((bundle) => (
                <Link
                  key={bundle._id}
                  to="/kit-bundles"
                  className="sport-bundle-card"
                >
                  <h3>{bundle.name}</h3>
                  <p>{bundle.description || "Curated multi-item sport bundle"}</p>
                  <span className="sport-bundle-cta">View Kit Bundle →</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* BUYING GUIDES */}
        {Array.isArray(sport.buyingGuides) && sport.buyingGuides.length > 0 && (
          <section className="sport-section">
            <h2 className="sport-section-title">{sport.name} Buying Guides</h2>
            <div className="sport-guides-list">
              {sport.buyingGuides.map((guide, idx) => {
                const isOpen = openGuideIdx === idx;
                return (
                  <div key={idx} className="sport-guide-accordion">
                    <button
                      type="button"
                      className="sport-guide-trigger"
                      onClick={() => setOpenGuideIdx(isOpen ? -1 : idx)}
                    >
                      <span>{guide.title}</span>
                      {isOpen ? <FiChevronUp /> : <FiChevronDown />}
                    </button>
                    {isOpen && (
                      <div className="sport-guide-body">
                        {guide.summary && <p>{guide.summary}</p>}
                        {Array.isArray(guide.tips) && guide.tips.length > 0 && (
                          <ul>
                            {guide.tips.map((tip, tIdx) => (
                              <li key={tIdx}>{tip}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default SportLanding;
