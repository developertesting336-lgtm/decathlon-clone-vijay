import React, { useEffect, useState, useRef, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  MdArrowBack,
  MdCloudUpload,
  MdDelete,
  MdKeyboardArrowDown,
  MdCheck,
  MdSearch,
} from "react-icons/md";
import toast from "react-hot-toast";
import api from "../../api/axios";
import RichTextEditor, { stripHtmlTags } from "./RichTextEditor";
import BrandSelect from "./BrandSelect";
import VariantMatrix, { buildVariantCombinations } from "./VariantMatrix";
import FanGearCustomizationSection, {
  DEFAULT_CUSTOMIZATION_CONFIG,
} from "./FanGearCustomizationSection";
import View360Section, { DEFAULT_VIEW360_CONFIG } from "./View360Section";
import {
  ALLOWED_IMAGE_ACCEPT,
  computeSyncedPricing,
  validateAllowedProductImages,
} from "./productFormHelpers";
import "../../styles/AddProduct.css";

const EditProduct = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [brandOptions, setBrandOptions] = useState([]);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [categorySearchQuery, setCategorySearchQuery] = useState("");
  const categoryDropdownRef = useRef(null);
  const [existingImages, setExistingImages] = useState([]);
  const [newImages, setNewImages] = useState([]);
  const [view360Config, setView360Config] = useState(DEFAULT_VIEW360_CONFIG);
  const [existingFrames360, setExistingFrames360] = useState([]);
  const [newFrames360, setNewFrames360] = useState([]);
  const [customSubcategoryMode, setCustomSubcategoryMode] = useState(false);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        categoryDropdownRef.current &&
        !categoryDropdownRef.current.contains(event.target)
      ) {
        setCategoryDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    price: "",
    discountPrice: "",
    discountPercent: "",
    onSale: false,
    subcategory: "",
    stock: "",
    brand: "Decathlon",
    gender: "Unisex",
    size: "",
    color: "",
    status: "active",
    publishAt: "",
    unpublishAt: "",
    sport: "",
    league: "",
    team: "",
    merchType: "",
    kitType: "",
    season: "",
  });

  const [customizationConfig, setCustomizationConfig] = useState(
    DEFAULT_CUSTOMIZATION_CONFIG,
  );

  const [variants, setVariants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const getImageUrl = (image) => {
    if (!image) return "";
    if (image.startsWith("http://") || image.startsWith("https://")) {
      return image;
    }
    const apiBaseUrl = api.defaults.baseURL || "";
    const backendUrl = apiBaseUrl.replace(/\/api\/?$/, "");
    if (image.startsWith("/uploads/")) return `${backendUrl}${image}`;
    if (image.startsWith("uploads/")) return `${backendUrl}/${image}`;
    return image;
  };

  const availableSubcategories = useMemo(() => {
    const subcatSet = new Set();
    if (selectedCategories.length && categories.length) {
      selectedCategories.forEach((catId) => {
        const cat = categories.find((c) => String(c._id) === String(catId));
        if (cat) {
          if (Array.isArray(cat.subcategories)) {
            cat.subcategories.forEach((s) => {
              if (typeof s === "string" && s.trim()) subcatSet.add(s.trim());
              else if (s && s.name && typeof s.name === "string" && s.name.trim()) {
                subcatSet.add(s.name.trim());
              }
            });
          }
          if (typeof cat.subcategory === "string" && cat.subcategory.trim()) {
            cat.subcategory
              .split(/[,;\n]+/)
              .map((s) => s.trim())
              .filter(Boolean)
              .forEach((p) => subcatSet.add(p));
          }
        }
      });
    }
    if (formData.subcategory && !subcatSet.has(formData.subcategory)) {
      subcatSet.add(formData.subcategory);
    }
    return Array.from(subcatSet);
  }, [selectedCategories, categories, formData.subcategory]);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);

        const [productResponse, categoryResponse, allProdsRes] =
          await Promise.all([
            api.get(`/products/${id}`),
            api.get("/categories"),
            api.get("/products?admin=true&limit=500"),
          ]);

        const product = productResponse.data.product;
        setCategories(categoryResponse.data.categories || []);

        const prods = allProdsRes.data?.products || [];
        setBrandOptions([
          ...new Set(
            prods.map((p) => (p.brand || "").trim()).filter(Boolean)
          ),
        ]);

        let catIds = [];
        if (Array.isArray(product.categories) && product.categories.length > 0) {
          catIds = product.categories.map((c) => c._id || c);
        } else if (product.category) {
          catIds = [product.category._id || product.category];
        }
        setSelectedCategories(catIds);

        const sizeStr = Array.isArray(product.size)
          ? product.size.join(", ")
          : product.size || "";
        const colorStr = Array.isArray(product.color)
          ? product.color.join(", ")
          : product.color || "";

        const derivedStatus =
          product.status || (product.isActive === false ? "draft" : "active");

        const effective =
          Number(product.discountPrice) > 0
            ? Number(product.discountPrice)
            : Number(product.price) || 0;

        const loadedVariants =
          Array.isArray(product.variants) && product.variants.length > 0
            ? product.variants
            : buildVariantCombinations(
                sizeStr,
                colorStr,
                [],
                effective,
                Number(product.stock) || 0
              );

        setVariants(loadedVariants);

        const toLocalInput = (val) => {
          if (!val) return "";
          const d = new Date(val);
          if (Number.isNaN(d.getTime())) return "";
          const pad = (n) => String(n).padStart(2, "0");
          return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
            d.getHours()
          )}:${pad(d.getMinutes())}`;
        };

        setFormData({
          name: product.name || "",
          description: product.description || "",
          price: product.price ?? "",
          discountPrice: product.discountPrice || "",
          discountPercent: product.discountPercent || "",
          onSale: product.onSale ?? false,
          subcategory: product.subcategory || "",
          stock: product.stock ?? "",
          brand: product.brand || "Decathlon",
          gender: product.gender || "Unisex",
          size: sizeStr,
          color: colorStr,
          status: derivedStatus,
          publishAt: toLocalInput(product.publishAt),
          unpublishAt: toLocalInput(product.unpublishAt),
          sport: product.sport || "",
          league: product.league || "",
          team: product.team || "",
          merchType: product.merchType || "",
          kitType: product.kitType || "",
          season: product.season || "",
        });

        setCustomizationConfig({
          ...DEFAULT_CUSTOMIZATION_CONFIG,
          ...(product.customizationConfig || {}),
          previewConfig: {
            ...DEFAULT_CUSTOMIZATION_CONFIG.previewConfig,
            ...(product.customizationConfig?.previewConfig || {}),
          },
          availablePatches: Array.isArray(
            product.customizationConfig?.availablePatches,
          )
            ? product.customizationConfig.availablePatches
            : [],
        });

        setExistingImages(product.images || []);
        setView360Config({
          ...DEFAULT_VIEW360_CONFIG,
          enabled: Boolean(product.view360?.enabled),
          autoRotate: Boolean(product.view360?.autoRotate),
          spinSpeedMs: Number(product.view360?.spinSpeedMs || 80),
          defaultFrame: Number(product.view360?.defaultFrame || 0),
        });
        setExistingFrames360(
          Array.isArray(product.view360?.frames) ? product.view360.frames : []
        );
      } catch (error) {
        toast.error(
          error.response?.data?.message || "Failed to load product"
        );
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [id]);

  const handleCategoryToggle = (catId) => {
    setSelectedCategories((prev) =>
      prev.includes(catId)
        ? prev.filter((item) => item !== catId)
        : [...prev, catId]
    );
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    if (name === "price" || name === "discountPrice" || name === "discountPercent") {
      setFormData((prev) => computeSyncedPricing(name, value, prev));
      return;
    }

    if (name === "size" || name === "color") {
      setFormData((prev) => {
        const next = { ...prev, [name]: value };
        const effective =
          Number(next.discountPrice) > 0
            ? Number(next.discountPrice)
            : Number(next.price) || 0;
        const nextVariants = buildVariantCombinations(
          next.size,
          next.color,
          variants,
          effective,
          Number(next.stock) || 0
        );
        setVariants(nextVariants);
        return next;
      });
      return;
    }

    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleVariantsChange = (updatedVariants) => {
    setVariants(updatedVariants);
    if (updatedVariants.length > 0) {
      const totalStock = updatedVariants.reduce(
        (sum, v) => sum + (Number(v.stock) || 0),
        0
      );
      setFormData((prev) => ({ ...prev, stock: String(totalStock) }));
    }
  };

  const handleImageChange = (e) => {
    const selectedFiles = Array.from(e.target.files || []);
    e.target.value = "";
    if (selectedFiles.length === 0) return;

    const { valid, rejected } = validateAllowedProductImages(selectedFiles);
    if (rejected.length > 0) {
      toast.error(
        `Only JPG, PNG, and WEBP images are allowed. Rejected: ${rejected.join(", ")}`
      );
    }
    if (valid.length === 0) return;

    if (valid.length > 5) {
      toast.error("You can select maximum 5 new images");
      return;
    }

    setNewImages(valid);
  };

  const removeExistingImage = (index) => {
    setExistingImages((prev) =>
      prev.filter((_, imageIndex) => imageIndex !== index)
    );
    toast.success("Image removed");
  };

  const removeNewImage = (index) => {
    setNewImages((prev) =>
      prev.filter((_, imageIndex) => imageIndex !== index)
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const hasDescription = Boolean(stripHtmlTags(formData.description));
    const totalStockValue =
      variants.length > 0
        ? variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)
        : Number(formData.stock || 0);

    if (
      !formData.name.trim() ||
      !hasDescription ||
      !formData.price ||
      selectedCategories.length === 0
    ) {
      toast.error(
        "Please fill all required fields and select at least 1 category"
      );
      return;
    }

    if (Number(formData.price) < 0) {
      toast.error("Price cannot be negative");
      return;
    }

    if (formData.discountPrice && Number(formData.discountPrice) < 0) {
      toast.error("Discount price cannot be negative");
      return;
    }

    if (
      formData.discountPrice &&
      Number(formData.discountPrice) > Number(formData.price)
    ) {
      toast.error("Discount price cannot be greater than price");
      return;
    }

    if (totalStockValue < 0 || Number.isNaN(totalStockValue)) {
      toast.error("Stock cannot be negative");
      return;
    }

    try {
      setSaving(true);

      const data = new FormData();
      data.append("name", formData.name.trim());
      data.append("description", formData.description.trim());
      data.append("price", formData.price);
      data.append("discountPrice", formData.discountPrice || 0);
      data.append("discountPercent", formData.discountPercent || 0);
      data.append("onSale", formData.onSale);

      selectedCategories.forEach((catId) => {
        data.append("categories", catId);
      });
      data.append("category", selectedCategories[0]);
      data.append(
        "subcategory",
        formData.subcategory ? formData.subcategory.trim() : ""
      );
      data.append("stock", String(totalStockValue));
      data.append("brand", (formData.brand || "Decathlon").trim());
      data.append("status", formData.status || "active");
      data.append("isActive", String(formData.status === "active"));
      data.append(
        "publishAt",
        formData.publishAt ? new Date(formData.publishAt).toISOString() : ""
      );
      data.append(
        "unpublishAt",
        formData.unpublishAt ? new Date(formData.unpublishAt).toISOString() : ""
      );
      data.append("gender", formData.gender || "Unisex");
      data.append("sport", (formData.sport || "").trim());
      data.append("league", (formData.league || "").trim());
      data.append("team", (formData.team || "").trim());
      data.append("merchType", formData.merchType || "");
      data.append("kitType", formData.kitType || "");
      data.append("season", (formData.season || "").trim());
      data.append("customizationConfig", JSON.stringify(customizationConfig));

      if (formData.size.trim()) {
        formData.size
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
          .forEach((item) => data.append("size", item));
      }

      if (formData.color.trim()) {
        formData.color
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
          .forEach((item) => data.append("color", item));
      }

      data.append("variants", JSON.stringify(variants));
      data.append("existingImages", JSON.stringify(existingImages));

      newImages.forEach((image) => {
        data.append("images", image);
      });

      data.append("view360", JSON.stringify(view360Config));
      data.append("existingFrames360", JSON.stringify(existingFrames360));
      newFrames360.forEach((frame) => {
        data.append("frames360", frame);
      });

      await api.put(`/products/${id}`, data);
      toast.success("Product updated successfully");

      setTimeout(() => {
        navigate("/products");
      }, 800);
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Failed to update product"
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="products-loading">Loading product...</div>;
  }

  return (
    <div className="add-product-page">
      <div className="add-product-header">
        <button
          type="button"
          className="back-btn"
          onClick={() => navigate("/products")}
        >
          <MdArrowBack />
          Back
        </button>

        <div>
          <h1>Edit Product</h1>
          <p>Update product details and images</p>
        </div>
      </div>

      <form className="add-product-form" onSubmit={handleSubmit}>
        <section className="form-section">
          <div className="section-title">
            <h2>Basic Information</h2>
          </div>

          <div className="form-grid">
            {/* NAME */}
            <div className="form-group full-width">
              <label>Product Name *</label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Enter product name"
              />
            </div>

            {/* RICH TEXT DESCRIPTION */}
            <div className="form-group full-width">
              <label>Description *</label>
              <RichTextEditor
                value={formData.description}
                onChange={(html) =>
                  setFormData((prev) => ({ ...prev, description: html }))
                }
                placeholder="Enter formatted product description..."
              />
            </div>

            {/* PRICE, DISCOUNT % & DISCOUNT PRICE (SYNCED) */}
            <div className="form-group">
              <label>Price (₹) *</label>
              <input
                type="number"
                name="price"
                value={formData.price}
                onChange={handleChange}
                min="0"
              />
            </div>

            <div className="form-group">
              <label>Discount (%)</label>
              <input
                type="number"
                name="discountPercent"
                value={formData.discountPercent}
                onChange={handleChange}
                placeholder="e.g. 20"
                min="0"
                max="100"
              />
              <small>Auto-calculates Discount Price from Price</small>
            </div>

            <div className="form-group">
              <label>Discount Price (₹)</label>
              <input
                type="number"
                name="discountPrice"
                value={formData.discountPrice}
                onChange={handleChange}
                min="0"
                step="0.01"
              />
              <small>Auto-calculates Discount (%) from Price</small>
            </div>

            {/* PRODUCT STATUS */}
            <div className="form-group">
              <label>Product Status</label>
              <select
                name="status"
                value={formData.status}
                onChange={handleChange}
                className="gender-select"
              >
                <option value="active">Published (Live in Store)</option>
                <option value="scheduled">Scheduled (Auto-Publish)</option>
                <option value="draft">Draft (Hidden from Store)</option>
                <option value="archived">Archived</option>
              </select>
            </div>

            {formData.status === "scheduled" && (
              <div className="form-group">
                <label>Launch Date &amp; Time *</label>
                <input
                  type="datetime-local"
                  name="publishAt"
                  value={formData.publishAt}
                  onChange={handleChange}
                  required
                />
                <small>Product will automatically publish at this time</small>
              </div>
            )}

            {(formData.status === "active" || formData.status === "scheduled") && (
              <div className="form-group">
                <label>Auto-Unpublish Date &amp; Time (Optional)</label>
                <input
                  type="datetime-local"
                  name="unpublishAt"
                  value={formData.unpublishAt}
                  onChange={handleChange}
                />
                <small>Optional: automatically revert to Draft at this time</small>
              </div>
            )}

            {/* CATEGORIES (MULTI-SELECT DROPDOWN) */}
            <div className="form-group full-width" ref={categoryDropdownRef}>
              <label>Categories * (Select one or more)</label>
              <div
                className={`multiselect-container ${
                  categoryDropdownOpen ? "open" : ""
                }`}
              >
                <div
                  className="multiselect-box"
                  onClick={() =>
                    setCategoryDropdownOpen(!categoryDropdownOpen)
                  }
                  tabIndex={0}
                >
                  <div className="multiselect-text">
                    {selectedCategories.length === 0 ? (
                      <span className="multiselect-placeholder">
                        Select Categories
                      </span>
                    ) : selectedCategories.length === 1 ? (
                      <span className="multiselect-value">
                        {categories.find((c) => c._id === selectedCategories[0])
                          ?.name || "Selected Category"}
                      </span>
                    ) : (
                      <span className="multiselect-value">
                        {
                          categories.find((c) => c._id === selectedCategories[0])
                            ?.name
                        }{" "}
                        <span className="multiselect-badge">
                          +{selectedCategories.length - 1} more
                        </span>
                      </span>
                    )}
                  </div>
                  <MdKeyboardArrowDown
                    className={`multiselect-arrow ${
                      categoryDropdownOpen ? "rotate" : ""
                    }`}
                  />
                </div>

                {categoryDropdownOpen && (
                  <div className="multiselect-dropdown">
                    <div
                      className="multiselect-search-box"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <MdSearch className="multiselect-search-icon" />
                      <input
                        type="text"
                        placeholder="Search categories..."
                        value={categorySearchQuery}
                        onChange={(e) => setCategorySearchQuery(e.target.value)}
                      />
                    </div>
                    {categories.length === 0 ? (
                      <div className="multiselect-empty">
                        No categories available
                      </div>
                    ) : (
                      <div className="multiselect-options">
                        {categories
                          .filter((cat) =>
                            cat.name
                              .toLowerCase()
                              .includes(categorySearchQuery.toLowerCase())
                          )
                          .map((cat) => {
                            const isSelected = selectedCategories.includes(
                              cat._id
                            );
                            return (
                              <div
                                key={cat._id}
                                className={`multiselect-option ${
                                  isSelected ? "selected" : ""
                                }`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCategoryToggle(cat._id);
                                }}
                              >
                                <div
                                  className={`multiselect-checkbox ${
                                    isSelected ? "checked" : ""
                                  }`}
                                >
                                  {isSelected && <MdCheck />}
                                </div>
                                <span className="multiselect-option-label">
                                  {cat.name}
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* DEPENDENT SUBCATEGORY DROPDOWN */}
            <div className="form-group full-width">
              <label>Subcategory</label>
              <select
                className="gender-select"
                value={customSubcategoryMode ? "__custom__" : formData.subcategory}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "__custom__") {
                    setCustomSubcategoryMode(true);
                    setFormData((prev) => ({ ...prev, subcategory: "" }));
                  } else {
                    setCustomSubcategoryMode(false);
                    setFormData((prev) => ({ ...prev, subcategory: val }));
                  }
                }}
                disabled={selectedCategories.length === 0}
              >
                <option value="">Select Subcategory (optional)</option>
                {availableSubcategories.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
                {selectedCategories.length > 0 && (
                  <option value="__custom__">+ Enter custom subcategory</option>
                )}
              </select>

              {customSubcategoryMode && (
                <input
                  type="text"
                  name="subcategory"
                  value={formData.subcategory}
                  onChange={handleChange}
                  placeholder="Enter custom subcategory name"
                  style={{ marginTop: 8 }}
                />
              )}
            </div>

            {/* STOCK */}
            <div className="form-group">
              <label>
                {variants.length > 0 ? "Total Stock (Auto-computed)" : "Stock *"}
              </label>
              <input
                type="number"
                name="stock"
                value={formData.stock}
                onChange={handleChange}
                min="0"
                readOnly={variants.length > 0}
              />
              {variants.length > 0 && (
                <small>Calculated automatically from variant stocks below</small>
              )}
            </div>

            {/* SEARCHABLE BRAND DROPDOWN */}
            <div className="form-group">
              <label>Brand</label>
              <BrandSelect
                value={formData.brand}
                options={brandOptions}
                onChange={(brand) =>
                  setFormData((prev) => ({ ...prev, brand }))
                }
              />
            </div>

            {/* GENDER */}
            <div className="form-group">
              <label>Gender</label>
              <select
                name="gender"
                value={formData.gender}
                onChange={handleChange}
                className="gender-select"
              >
                <option value="Men">Men</option>
                <option value="Women">Women</option>
                <option value="Kids">Kids</option>
                <option value="Unisex">Unisex</option>
              </select>
            </div>

            {/* ON SALE */}
            <div className="form-group">
              <label>On Sale</label>
              <div className="sale-toggle">
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    name="onSale"
                    checked={formData.onSale}
                    onChange={handleChange}
                  />
                  <span className="toggle-slider"></span>
                </label>
                <span className="sale-label">
                  {formData.onSale ? "Yes" : "No"}
                </span>
              </div>
            </div>

            {/* SIZE & COLOR -> VARIANT MATRIX */}
            <div className="form-group">
              <label>Sizes (for Variants)</label>
              <input
                type="text"
                name="size"
                value={formData.size}
                onChange={handleChange}
                placeholder="S, M, L, XL"
              />
              <small>Separate sizes with commas to generate variants</small>
            </div>

            <div className="form-group">
              <label>Colors (for Variants)</label>
              <input
                type="text"
                name="color"
                value={formData.color}
                onChange={handleChange}
                placeholder="Black, Blue, White"
              />
              <small>Separate colors with commas to generate variants</small>
            </div>

            {variants.length > 0 && (
              <div className="form-group full-width">
                <VariantMatrix
                  variants={variants}
                  onChange={handleVariantsChange}
                />
              </div>
            )}
          </div>
        </section>

        <FanGearCustomizationSection
          formData={formData}
          onFieldChange={handleChange}
          customizationConfig={customizationConfig}
          onCustomizationChange={setCustomizationConfig}
        />

        {/* EXISTING IMAGES */}
        <section className="form-section">
          <div className="section-title">
            <h2>Existing Images</h2>
            <span>
              {existingImages.length} image
              {existingImages.length !== 1 ? "s" : ""}
            </span>
          </div>

          {existingImages.length > 0 ? (
            <div className="image-preview-grid">
              {existingImages.map((image, index) => (
                <div className="image-preview" key={`${image}-${index}`}>
                  <img
                    src={getImageUrl(image)}
                    alt={`Product ${index + 1}`}
                  />
                  <button
                    type="button"
                    onClick={() => removeExistingImage(index)}
                    title="Remove image"
                  >
                    <MdDelete />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="no-existing-images">No existing images</p>
          )}
        </section>

        {/* NEW IMAGES (JPG, PNG, WEBP ONLY) */}
        <section className="form-section">
          <div className="section-title">
            <h2>Add New Images</h2>
            <span>Maximum 5 images</span>
          </div>

          <label className="upload-box">
            <input
              type="file"
              accept={ALLOWED_IMAGE_ACCEPT}
              multiple
              hidden
              onChange={handleImageChange}
            />
            <MdCloudUpload />
            <strong>Upload New Images</strong>
            <span>Strictly JPG, PNG, or WEBP supported (max 5 images)</span>
          </label>

          {newImages.length > 0 && (
            <div className="image-preview-grid">
              {newImages.map((image, index) => (
                <div className="image-preview" key={`${image.name}-${index}`}>
                  <img
                    src={URL.createObjectURL(image)}
                    alt={`New ${index + 1}`}
                  />
                  <button
                    type="button"
                    onClick={() => removeNewImage(index)}
                    title="Remove image"
                  >
                    <MdDelete />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <View360Section
          view360Config={view360Config}
          onConfigChange={setView360Config}
          existingFrames={existingFrames360}
          onExistingFramesChange={setExistingFrames360}
          newFrames={newFrames360}
          onNewFramesChange={setNewFrames360}
          resolveImageUrl={getImageUrl}
        />

        {/* ACTIONS */}
        <div className="form-actions">
          <button
            type="button"
            className="cancel-product-btn"
            onClick={() => navigate("/products")}
            disabled={saving}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="save-product-btn"
            disabled={saving}
          >
            {saving ? "Updating..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default EditProduct;
