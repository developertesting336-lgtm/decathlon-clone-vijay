import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  MdAdd,
  MdArrowBack,
  MdClose,
  MdCloudUpload,
  MdDelete,
} from "react-icons/md";
import toast from "react-hot-toast";
import api from "../../api/axios";
import "../../styles/category/EditCategory.css";

const slugify = (text = "") =>
  String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const EditCategory = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(true);
  const [parentCategory, setParentCategory] = useState("");
  const [parentOptions, setParentOptions] = useState([]);
  const [collectionTags, setCollectionTags] = useState([]);
  const [newTagInput, setNewTagInput] = useState("");
  const [subcategories, setSubcategories] = useState([]);
  const [newSubInput, setNewSubInput] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [existingImage, setExistingImage] = useState("");
  const [newImage, setNewImage] = useState(null);
  const [preview, setPreview] = useState("");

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

  useEffect(() => {
    const fetchCategory = async () => {
      try {
        setLoading(true);
        const [catRes, allRes] = await Promise.all([
          api.get(`/categories/${id}`),
          api.get("/categories"),
        ]);

        const category = catRes.data.category;
        const allCats = allRes.data?.categories || [];

        setParentOptions(allCats.filter((c) => c._id !== id));
        const loadedName = category.name || "";
        const loadedSlug = category.slug || slugify(loadedName);
        setName(loadedName);
        setSlug(loadedSlug);
        setSlugEdited(Boolean(category.slug && category.slug !== slugify(loadedName)));
        setParentCategory(
          category.parentCategory?._id || category.parentCategory || ""
        );
        const initialTags =
          Array.isArray(category.tags) && category.tags.length > 0
            ? category.tags
            : (category.subcategory || "")
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
        setCollectionTags(initialTags);
        setSubcategories(
          Array.isArray(category.subcategories) ? category.subcategories : []
        );
        setIsActive(category.isActive !== false);
        setExistingImage(category.image || "");
      } catch (error) {
        toast.error(
          error.response?.data?.message || "Failed to load category"
        );
      } finally {
        setLoading(false);
      }
    };

    fetchCategory();
  }, [id]);

  const handleNameChange = (val) => {
    setName(val);
    if (!slugEdited) {
      setSlug(slugify(val));
    }
  };

  const addChipsFromInput = (raw, currentList, setter, clearInput) => {
    const parts = String(raw || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    const next = [...currentList];
    for (const part of parts) {
      if (!next.some((item) => item.toLowerCase() === part.toLowerCase())) {
        next.push(part);
      }
    }
    setter(next);
    clearInput("");
  };

  const handleAddSubcategoryChip = () => {
    addChipsFromInput(newSubInput, subcategories, setSubcategories, setNewSubInput);
  };

  const handleRemoveSubcategoryChip = (idx) => {
    setSubcategories((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddTagChip = (override) => {
    addChipsFromInput(
      override !== undefined ? override : newTagInput,
      collectionTags,
      setCollectionTags,
      override !== undefined ? () => {} : setNewTagInput
    );
  };

  const handleRemoveTagChip = (idx) => {
    setCollectionTags((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNewImage(file);
    setPreview(URL.createObjectURL(file));
  };

  const removeNewImage = () => {
    setNewImage(null);
    setPreview("");
  };

  const removeExistingImage = () => {
    setExistingImage("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!name.trim()) {
      toast.error("Category name is required");
      return;
    }

    try {
      setSaving(true);

      const data = new FormData();
      data.append("name", name.trim());
      data.append("slug", slugify(slug || name.trim()));
      data.append("parentCategory", parentCategory || "");
      data.append("tags", JSON.stringify(collectionTags));
      data.append("subcategory", collectionTags.join(", "));
      data.append("subcategories", JSON.stringify(subcategories));
      data.append("isActive", isActive);

      if (newImage) {
        data.append("image", newImage);
      }

      data.append("existingImage", existingImage);

      await api.put(`/categories/${id}`, data);
      toast.success("Category updated successfully");

      setTimeout(() => {
        navigate("/categories");
      }, 800);
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Failed to update category"
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="categories-loading">Loading category...</div>;
  }

  return (
    <div className="edit-category-page">
      <div className="edit-category-header">
        <button
          type="button"
          className="category-back-btn"
          onClick={() => navigate("/categories")}
        >
          <MdArrowBack />
          Back
        </button>

        <div>
          <h1>Edit Category</h1>
          <p>Update category details, SEO slug, and child subcategories</p>
        </div>
      </div>

      <form className="edit-category-form" onSubmit={handleSubmit}>
        <section className="category-form-section">
          <div className="category-section-title">
            <h2>Category Information</h2>
          </div>

          <div className="category-form-group">
            <label>Category Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Enter category name"
            />
          </div>

          <div className="category-form-group">
            <label>URL Slug (SEO)</label>
            <input
              type="text"
              value={slug}
              onChange={(e) => {
                setSlugEdited(true);
                setSlug(e.target.value);
              }}
              placeholder="e.g. breathable-tshirts"
            />
            <small style={{ color: "#64748b", fontSize: 12 }}>
              Storefront URL: /category/{slugify(slug || name) || "..."}
            </small>
          </div>

          <div className="category-form-group">
            <label>Parent Category (Optional)</label>
            <select
              value={parentCategory}
              onChange={(e) => setParentCategory(e.target.value)}
              style={{
                height: 42,
                padding: "0 12px",
                border: "1px solid #d1d5db",
                borderRadius: 8,
                fontSize: 14,
              }}
            >
              <option value="">None (Top-level Category)</option>
              {parentOptions.map((cat) => (
                <option key={cat._id} value={cat._id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="category-form-group" id="subcategories">
            <label>Child Subcategories (for Product Forms)</label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                type="text"
                value={newSubInput}
                onChange={(e) => setNewSubInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddSubcategoryChip();
                  }
                }}
                placeholder="e.g. Sneakers, Boots, Sandals..."
              />
              <button
                type="button"
                className="category-back-btn"
                onClick={handleAddSubcategoryChip}
              >
                <MdAdd /> Add
              </button>
            </div>
            {subcategories.length > 0 && (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 6,
                  marginTop: 8,
                }}
              >
                {subcategories.map((sub, idx) => (
                  <span
                    key={idx}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      background: "#eef2ff",
                      color: "#3548c4",
                      padding: "4px 10px",
                      borderRadius: 999,
                      fontSize: 12.5,
                      fontWeight: 600,
                    }}
                  >
                    {sub}
                    <button
                      type="button"
                      onClick={() => handleRemoveSubcategoryChip(idx)}
                      style={{
                        background: "none",
                        border: "none",
                        color: "#3548c4",
                        cursor: "pointer",
                        display: "inline-flex",
                        padding: 0,
                      }}
                    >
                      <MdClose size={14} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="category-form-group">
            <label>Collection / Section Tags (Optional)</label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                type="text"
                value={newTagInput}
                onChange={(e) => setNewTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    handleAddTagChip();
                  }
                }}
                placeholder="e.g. Everyday Essentials, Category Showcase"
              />
              <button
                type="button"
                className="category-back-btn"
                onClick={() => handleAddTagChip()}
              >
                <MdAdd /> Add
              </button>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
              {["Everyday Essentials", "Category Showcase"].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleAddTagChip(preset)}
                  style={{
                    fontSize: 11.5,
                    padding: "2px 8px",
                    borderRadius: 999,
                    border: "1px dashed #cbd5e1",
                    background: "#f8fafc",
                    color: "#475569",
                    cursor: "pointer",
                  }}
                >
                  + {preset}
                </button>
              ))}
            </div>
            {collectionTags.length > 0 && (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 6,
                  marginTop: 8,
                }}
              >
                {collectionTags.map((tag, idx) => (
                  <span
                    key={idx}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      background: "#f1f5f9",
                      color: "#334155",
                      border: "1px solid #cbd5e1",
                      padding: "4px 10px",
                      borderRadius: 999,
                      fontSize: 12.5,
                      fontWeight: 600,
                    }}
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => handleRemoveTagChip(idx)}
                      style={{
                        background: "none",
                        border: "none",
                        color: "#475569",
                        cursor: "pointer",
                        display: "inline-flex",
                        padding: 0,
                      }}
                    >
                      <MdClose size={14} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="category-form-group">
            <label className="category-active-checkbox">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>Category Active</span>
            </label>
          </div>
        </section>

        <section className="category-form-section">
          <div className="category-section-title">
            <h2>Existing Image</h2>
          </div>

          {existingImage ? (
            <div className="category-image-preview-wrapper">
              <div className="category-image-preview">
                <img
                  src={getImageUrl(existingImage)}
                  alt="Category"
                  style={{ objectFit: "cover" }}
                />
                <button
                  type="button"
                  onClick={removeExistingImage}
                  title="Remove image"
                >
                  <MdDelete />
                </button>
              </div>
            </div>
          ) : (
            <p className="no-category-image">No existing image</p>
          )}
        </section>

        <section className="category-form-section">
          <div className="category-section-title">
            <h2>Replace Image</h2>
            <span>Optional</span>
          </div>

          <label className="category-upload-box">
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              hidden
              onChange={handleImageChange}
            />
            <MdCloudUpload />
            <strong>Upload New Image</strong>
            <span>JPG, PNG or WEBP supported</span>
          </label>

          {preview && (
            <div className="category-image-preview-wrapper">
              <div className="category-image-preview">
                <img
                  src={preview}
                  alt="New Preview"
                  style={{ objectFit: "cover" }}
                />
                <button
                  type="button"
                  onClick={removeNewImage}
                  title="Remove image"
                >
                  <MdDelete />
                </button>
              </div>
            </div>
          )}
        </section>

        <div className="category-form-actions">
          <button
            type="button"
            className="category-cancel-btn"
            onClick={() => navigate("/categories")}
            disabled={saving}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="category-save-btn"
            disabled={saving}
          >
            {saving ? "Updating..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default EditCategory;
