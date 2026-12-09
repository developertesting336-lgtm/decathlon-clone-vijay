import React, { useEffect, useState, useRef, useMemo } from "react";
import { useNavigate } from "react-router-dom";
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

const AddProduct = () => {
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [brandOptions, setBrandOptions] = useState([]);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [categorySearchQuery, setCategorySearchQuery] = useState("");
  const categoryDropdownRef = useRef(null);
  const [images, setImages] = useState([]);
  const [view360Config, setView360Config] = useState(DEFAULT_VIEW360_CONFIG);
  const [frames360, setFrames360] = useState([]);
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
    subcategory: "",
    stock: "",
    brand: "Decathlon",
    gender: "Unisex",
    size: "",
    color: "",
    status: "active",
    publishAt: "",
    unpublishAt: "",
    onSale: false,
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
  const [loading, setLoading] = useState(false);
  const [categoryLoading, setCategoryLoading] = useState(true);

  // Extract available subcategories related to selected categories
  const availableSubcategories = useMemo(() => {
    if (!selectedCategories.length || !categories.length) return [];
    const subcatSet = new Set();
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
    return Array.from(subcatSet);
  }, [selectedCategories, categories]);

  // Reset subcategory when selected categories change and current subcategory is no longer valid
  useEffect(() => {
    if (
      !customSubcategoryMode &&
      formData.subcategory &&
      availableSubcategories.length > 0 &&
      !availableSubcategories.includes(formData.subcategory)
    ) {
      setFormData((prev) => ({ ...prev, subcategory: "" }));
    }
  }, [availableSubcategories, customSubcategoryMode, formData.subcategory]);

  // Load categories and existing brands
  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        const [catRes, prodRes] = await Promise.all([
          api.get("/categories"),
          api.get("/products?admin=true&limit=500"),
        ]);
        setCategories(catRes.data.categories || []);
        const prods = prodRes.data?.products || [];
        const uniqueBrands = [
          ...new Set(
            prods.map((p) => (p.brand || "").trim()).filter(Boolean)
          ),
        ];
        setBrandOptions(uniqueBrands);
      } catch (error) {
        toast.error(
          error.response?.data?.message || "Failed to load categories"
        );
      } finally {
        setCategoryLoading(false);
      }
    };

    fetchInitialData();
  }, []);

  const handleCategoryToggle = (catId) => {
    setSelectedCategories((prev) =>
      prev.includes(catId)
        ? prev.filter((id) => id !== catId)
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
      toast.error("You can upload maximum 5 images");
      return;
    }

    setImages(valid);
  };

  const removeImage = (index) => {
    setImages((prev) => prev.filter((_, imageIndex) => imageIndex !== index));
    toast.success("Image removed");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const hasDescription = Boolean(stripHtmlTags(formData.description));
    const totalStockValue =
      variants.length > 0
        ? variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)
        : Number(formData.stock);

    if (
      !formData.name.trim() ||
      !hasDescription ||
      !formData.price ||
      selectedCategories.length === 0 ||
      (variants.length === 0 && formData.stock === "")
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

    if (images.length === 0) {
      toast.error("Please select at least one product image");
      return;
    }

    try {
      setLoading(true);

      const data = new FormData();
      data.append("name", formData.name.trim());
      data.append("description", formData.description.trim());
      data.append("price", formData.price);
      data.append("discountPrice", formData.discountPrice || 0);
      data.append("discountPercent", formData.discountPercent || 0);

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
      data.append("gender", formData.gender || "Unisex");
      data.append("status", formData.status || "active");
      data.append("isActive", String(formData.status === "active"));
      if (formData.publishAt) {
        data.append("publishAt", new Date(formData.publishAt).toISOString());
      }
      if (formData.unpublishAt) {
        data.append("unpublishAt", new Date(formData.unpublishAt).toISOString());
      }
      data.append("onSale", formData.onSale);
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

      if (variants.length > 0) {
        data.append("variants", JSON.stringify(variants));
      }

      images.forEach((image) => {
        data.append("images", image);
      });

      data.append("view360", JSON.stringify(view360Config));
      frames360.forEach((frame) => {
        data.append("frames360", frame);
      });

      await api.post("/products", data);
      toast.success("Product added successfully");

      setTimeout(() => {
        navigate("/products");
      }, 800);
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Failed to add product"
      );
    } finally {
      setLoading(false);
    }
  };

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
          <h1>Add Product</h1>
          <p>Create a new product</p>
        </div>
      </div>

      <form className="add-product-form" onSubmit={handleSubmit}>
        <section className="form-section">
          <div className="section-title">
            <h2>Basic Information</h2>
          </div>

          <div className="form-grid">
            {/* PRODUCT NAME */}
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
                placeholder="Enter formatted product description, features, and links..."
              />
            </div>

            {/* PRICE, DISCOUNT PRICE & DISCOUNT % (SYNCED) */}
            <div className="form-group">
              <label>Price (₹) *</label>
              <input
                type="number"
                name="price"
                value={formData.price}
                onChange={handleChange}
                placeholder="1999"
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
                placeholder="1599.20"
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
                    !categoryLoading &&
                    setCategoryDropdownOpen(!categoryDropdownOpen)
                  }
                  tabIndex={0}
                >
                  <div className="multiselect-text">
                    {categoryLoading ? (
                      <span className="multiselect-placeholder">
                        Loading categories...
                      </span>
                    ) : selectedCategories.length === 0 ? (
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
                <option value="">
                  {selectedCategories.length === 0
                    ? "Select a category first..."
                    : "Select Subcategory (optional)"}
                </option>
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
                placeholder="50"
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
                placeholder="6, 7, 8, 9"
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
                placeholder="Black, Blue"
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

        {/* PRODUCT IMAGES (JPG, PNG, WEBP ONLY) */}
        <section className="form-section">
          <div className="section-title">
            <h2>Product Images</h2>
            <span>Maximum 5 images</span>
          </div>

          <label className="upload-box">
            <input
              type="file"
              accept={ALLOWED_IMAGE_ACCEPT}
              multiple
              onChange={handleImageChange}
              hidden
            />
            <MdCloudUpload />
            <strong>Upload Product Images</strong>
            <span>Strictly JPG, PNG, or WEBP supported (max 5 images)</span>
          </label>

          {images.length > 0 && (
            <div className="image-preview-grid">
              {images.map((image, index) => (
                <div className="image-preview" key={`${image.name}-${index}`}>
                  <img
                    src={URL.createObjectURL(image)}
                    alt={`Preview ${index + 1}`}
                  />
                  <button
                    type="button"
                    onClick={() => removeImage(index)}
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
          newFrames={frames360}
          onNewFramesChange={setFrames360}
        />

        {/* ACTIONS */}
        <div className="form-actions">
          <button
            type="button"
            className="cancel-product-btn"
            onClick={() => navigate("/products")}
            disabled={loading}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="save-product-btn"
            disabled={loading}
          >
            {loading ? "Saving..." : "Save Product"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default AddProduct;
