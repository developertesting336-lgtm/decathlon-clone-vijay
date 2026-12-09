import React, { useEffect, useState } from "react";
import {
  MdAdd,
  MdClose,
  MdCloudUpload,
  MdDelete,
  MdEdit,
  MdRefresh,
  MdSportsSoccer,
} from "react-icons/md";
import toast from "react-hot-toast";
import api from "../api/axios";
import { getCurrentAdminUser, hasPermission } from "../utils/rbac";
import "../styles/Sports.css";

const EMPTY_FORM = {
  name: "",
  slug: "",
  tagline: "",
  description: "",
  accentColor: "#3643ba",
  displayOrder: 0,
  isActive: true,
  heroImage: "",
  bannerImage: "",
  skillLevels: [
    { label: "Beginner", description: "Essential starter gear", filterTag: "" },
    { label: "Intermediate", description: "Regular training upgrades", filterTag: "" },
    { label: "Pro", description: "Competition-grade performance", filterTag: "" },
  ],
  buyingGuides: [],
};

const Sports = () => {
  const currentUser = getCurrentAdminUser();
  const canCreate = hasPermission(currentUser, "categories", "create");
  const canEdit = hasPermission(currentUser, "categories", "edit");
  const canDelete = hasPermission(currentUser, "categories", "delete");

  const [sports, setSports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [heroFile, setHeroFile] = useState(null);
  const [bannerFile, setBannerFile] = useState(null);

  const resolveImageUrl = (image) => {
    if (!image) return "";
    if (image.startsWith("http") || image.startsWith("blob:")) return image;
    const base = (api.defaults.baseURL || "").replace(/\/api\/?$/, "");
    return `${base}/${image.replace(/^\/+/, "")}`;
  };

  const fetchSports = async () => {
    try {
      setLoading(true);
      const res = await api.get("/sports/admin/all");
      setSports(res.data?.sports || []);
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to load sports");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSports();
  }, []);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setHeroFile(null);
    setBannerFile(null);
    setModalOpen(true);
  };

  const openEditModal = (sport) => {
    setEditingId(sport._id);
    setForm({
      name: sport.name || "",
      slug: sport.slug || "",
      tagline: sport.tagline || "",
      description: sport.description || "",
      accentColor: sport.accentColor || "#3643ba",
      displayOrder: Number(sport.displayOrder || 0),
      isActive: sport.isActive !== false,
      heroImage: sport.heroImage || "",
      bannerImage: sport.bannerImage || "",
      skillLevels:
        Array.isArray(sport.skillLevels) && sport.skillLevels.length > 0
          ? sport.skillLevels
          : EMPTY_FORM.skillLevels,
      buyingGuides: Array.isArray(sport.buyingGuides)
        ? sport.buyingGuides.map((g) => ({
            title: g.title || "",
            summary: g.summary || "",
            tipsText: Array.isArray(g.tips) ? g.tips.join("\n") : "",
          }))
        : [],
    });
    setHeroFile(null);
    setBannerFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Sport name is required");
      return;
    }

    try {
      setSaving(true);
      const payload = new FormData();
      payload.append("name", form.name.trim());
      if (form.slug.trim()) payload.append("slug", form.slug.trim());
      payload.append("tagline", form.tagline.trim());
      payload.append("description", form.description.trim());
      payload.append("accentColor", form.accentColor || "#3643ba");
      payload.append("displayOrder", String(Number(form.displayOrder || 0)));
      payload.append("isActive", String(Boolean(form.isActive)));
      payload.append("skillLevels", JSON.stringify(form.skillLevels));
      payload.append(
        "buyingGuides",
        JSON.stringify(
          form.buyingGuides
            .filter((g) => g.title.trim())
            .map((g) => ({
              title: g.title.trim(),
              summary: g.summary.trim(),
              tips: String(g.tipsText || "")
                .split("\n")
                .map((t) => t.trim())
                .filter(Boolean),
            }))
        )
      );

      if (heroFile) {
        payload.append("heroImage", heroFile);
      } else {
        payload.append("heroImage", form.heroImage || "");
      }

      if (bannerFile) {
        payload.append("bannerImage", bannerFile);
      } else {
        payload.append("bannerImage", form.bannerImage || "");
      }

      if (editingId) {
        await api.put(`/sports/${editingId}`, payload);
        toast.success("Sport landing page updated");
      } else {
        await api.post("/sports", payload);
        toast.success("Sport landing page created");
      }

      setModalOpen(false);
      fetchSports();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to save sport");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (sport) => {
    if (!window.confirm(`Delete "${sport.name}" landing page?`)) return;
    try {
      await api.delete(`/sports/${sport._id}`);
      toast.success("Sport deleted");
      fetchSports();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to delete sport");
    }
  };

  const addBuyingGuide = () => {
    setForm((prev) => ({
      ...prev,
      buyingGuides: [
        ...prev.buyingGuides,
        { title: "", summary: "", tipsText: "" },
      ],
    }));
  };

  const updateGuideField = (idx, field, value) => {
    setForm((prev) => {
      const next = [...prev.buyingGuides];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, buyingGuides: next };
    });
  };

  const removeBuyingGuide = (idx) => {
    setForm((prev) => ({
      ...prev,
      buyingGuides: prev.buyingGuides.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div className="admin-sports-page">
      <div className="admin-sports-header">
        <div>
          <h1>
            <MdSportsSoccer /> Shop by Sport
          </h1>
          <p>
            Configure dedicated landing pages, hero banners, skill levels, and
            buying guides for every sport.
          </p>
        </div>

        <div className="admin-sports-actions">
          <button
            type="button"
            className="sports-refresh-btn"
            onClick={fetchSports}
            disabled={loading}
          >
            <MdRefresh /> Refresh
          </button>
          {canCreate && (
            <button
              type="button"
              className="sports-add-btn"
              onClick={openCreateModal}
            >
              <MdAdd /> Add Sport Page
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="sports-empty">Loading sports...</div>
      ) : sports.length === 0 ? (
        <div className="sports-empty">
          No curated sport landing pages yet. Click "Add Sport Page" to create
          one.
        </div>
      ) : (
        <div className="sports-grid">
          {sports.map((sport) => (
            <div key={sport._id} className="sport-admin-card">
              <div
                className="sport-admin-thumb"
                style={{ backgroundColor: sport.accentColor || "#3643ba" }}
              >
                {sport.heroImage ? (
                  <img
                    src={resolveImageUrl(sport.heroImage)}
                    alt={sport.name}
                  />
                ) : (
                  <span>{sport.name}</span>
                )}
                <span
                  className={`sport-status-pill ${
                    sport.isActive ? "active" : "inactive"
                  }`}
                >
                  {sport.isActive ? "Active" : "Inactive"}
                </span>
              </div>

              <div className="sport-admin-body">
                <h3>{sport.name}</h3>
                <div className="sport-slug">/sport/{sport.slug}</div>
                <p>{sport.tagline || "No tagline set"}</p>

                <div className="sport-meta-row">
                  <span>{sport.productCount || 0} products</span>
                  <span>Order: {sport.displayOrder || 0}</span>
                </div>

                <div className="sport-card-footer">
                  {canEdit && (
                    <button
                      type="button"
                      className="sport-edit-btn"
                      onClick={() => openEditModal(sport)}
                    >
                      <MdEdit /> Edit
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      className="sport-delete-btn"
                      onClick={() => handleDelete(sport)}
                    >
                      <MdDelete /> Delete
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="sport-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div
            className="sport-modal-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sport-modal-header">
              <h2>{editingId ? "Edit Sport Page" : "Create Sport Page"}</h2>
              <button
                type="button"
                className="sport-modal-close"
                onClick={() => setModalOpen(false)}
              >
                <MdClose />
              </button>
            </div>

            <form className="sport-modal-form" onSubmit={handleSave}>
              <div className="sport-form-row">
                <label>
                  <span>Sport Name *</span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Football, Running, Cycling"
                    value={form.name}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, name: e.target.value }))
                    }
                  />
                </label>

                <label>
                  <span>URL Slug</span>
                  <input
                    type="text"
                    placeholder="auto-generated if blank"
                    value={form.slug}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, slug: e.target.value }))
                    }
                  />
                </label>
              </div>

              <label>
                <span>Tagline</span>
                <input
                  type="text"
                  placeholder="e.g. Engineered for pitch dominance"
                  value={form.tagline}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, tagline: e.target.value }))
                  }
                />
              </label>

              <label>
                <span>Description</span>
                <textarea
                  rows={3}
                  placeholder="Short overview shown on the sport landing page"
                  value={form.description}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                />
              </label>

              <div className="sport-form-row triple">
                <label>
                  <span>Accent Color</span>
                  <input
                    type="color"
                    value={form.accentColor}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, accentColor: e.target.value }))
                    }
                  />
                </label>

                <label>
                  <span>Display Order</span>
                  <input
                    type="number"
                    value={form.displayOrder}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        displayOrder: Number(e.target.value || 0),
                      }))
                    }
                  />
                </label>

                <label className="sport-active-check">
                  <input
                    type="checkbox"
                    checked={Boolean(form.isActive)}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, isActive: e.target.checked }))
                    }
                  />
                  <span>Active</span>
                </label>
              </div>

              <div className="sport-form-row">
                <label className="sport-upload-label">
                  <span>Hero Image</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setHeroFile(e.target.files?.[0] || null)}
                  />
                  {(heroFile || form.heroImage) && (
                    <img
                      className="sport-upload-preview"
                      src={
                        heroFile
                          ? URL.createObjectURL(heroFile)
                          : resolveImageUrl(form.heroImage)
                      }
                      alt="Hero preview"
                    />
                  )}
                </label>

                <label className="sport-upload-label">
                  <span>Banner Image (Optional)</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setBannerFile(e.target.files?.[0] || null)}
                  />
                  {(bannerFile || form.bannerImage) && (
                    <img
                      className="sport-upload-preview"
                      src={
                        bannerFile
                          ? URL.createObjectURL(bannerFile)
                          : resolveImageUrl(form.bannerImage)
                      }
                      alt="Banner preview"
                    />
                  )}
                </label>
              </div>

              <div className="sport-guides-block">
                <div className="sport-guides-header">
                  <strong>Buying Guides & Tips</strong>
                  <button
                    type="button"
                    className="sports-refresh-btn"
                    onClick={addBuyingGuide}
                  >
                    <MdCloudUpload style={{ display: "none" }} />
                    <MdAdd /> Add Guide
                  </button>
                </div>

                {form.buyingGuides.map((guide, idx) => (
                  <div key={idx} className="sport-guide-item">
                    <div className="sport-guide-top">
                      <input
                        type="text"
                        placeholder="Guide title (e.g. Choosing Football Boots)"
                        value={guide.title}
                        onChange={(e) =>
                          updateGuideField(idx, "title", e.target.value)
                        }
                      />
                      <button
                        type="button"
                        className="sport-delete-btn"
                        onClick={() => removeBuyingGuide(idx)}
                      >
                        <MdDelete />
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="Short summary"
                      value={guide.summary}
                      onChange={(e) =>
                        updateGuideField(idx, "summary", e.target.value)
                      }
                    />
                    <textarea
                      rows={2}
                      placeholder="Tips (one per line)"
                      value={guide.tipsText}
                      onChange={(e) =>
                        updateGuideField(idx, "tipsText", e.target.value)
                      }
                    />
                  </div>
                ))}
              </div>

              <div className="sport-modal-footer">
                <button
                  type="button"
                  className="sports-refresh-btn"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="sports-add-btn"
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save Sport Page"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Sports;
