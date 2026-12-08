import React, { useEffect, useMemo, useState } from "react";
import {
  MdAdd,
  MdClose,
  MdDelete,
  MdEdit,
  MdSearch,
  MdLayers,
} from "react-icons/md";
import toast from "react-hot-toast";
import api from "../api/axios";
import "../styles/KitBundles.css";

const EMPTY_FORM = {
  title: "",
  description: "",
  sport: "",
  league: "",
  team: "",
  bannerImage: "",
  discountType: "percentage",
  discountValue: 10,
  minItemsForDiscount: 2,
  isActive: true,
  validFrom: "",
  validUntil: "",
  items: [],
  anchorProducts: [],
};

const KitBundles = () => {
  const [bundles, setBundles] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [productSearch, setProductSearch] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const [bundleRes, prodRes] = await Promise.all([
        api.get("/bundles?admin=true"),
        api.get("/products?admin=true&limit=150"),
      ]);
      setBundles(bundleRes.data?.bundles || []);
      const prodList = Array.isArray(prodRes.data)
        ? prodRes.data
        : prodRes.data?.products || [];
      setProducts(prodList);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load kit bundles");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredBundles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return bundles;
    return bundles.filter(
      (b) =>
        (b.title || "").toLowerCase().includes(q) ||
        (b.sport || "").toLowerCase().includes(q) ||
        (b.league || "").toLowerCase().includes(q) ||
        (b.team || "").toLowerCase().includes(q),
    );
  }, [bundles, searchQuery]);

  const pickerProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products.slice(0, 25);
    return products
      .filter(
        (p) =>
          (p.name || "").toLowerCase().includes(q) ||
          (p.team || "").toLowerCase().includes(q) ||
          (p.league || "").toLowerCase().includes(q) ||
          (p.brand || "").toLowerCase().includes(q),
      )
      .slice(0, 25);
  }, [products, productSearch]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setProductSearch("");
    setModalOpen(true);
  };

  const openEditModal = (bundle) => {
    setEditingId(bundle._id);
    setForm({
      title: bundle.title || "",
      description: bundle.description || "",
      sport: bundle.sport || "",
      league: bundle.league || "",
      team: bundle.team || "",
      bannerImage: bundle.bannerImage || "",
      discountType: bundle.discountType || "percentage",
      discountValue: bundle.discountValue ?? 10,
      minItemsForDiscount: bundle.minItemsForDiscount ?? 2,
      isActive: bundle.isActive !== false,
      validFrom: bundle.validFrom ? bundle.validFrom.slice(0, 10) : "",
      validUntil: bundle.validUntil ? bundle.validUntil.slice(0, 10) : "",
      items: (bundle.items || []).map((it) => ({
        product: it.product?._id || it.product,
        productName: it.product?.name || "Product",
        productPrice: Number(it.product?.discountPrice || it.product?.price || 0),
        roleLabel: it.roleLabel || "",
        isRequired: it.isRequired !== false,
        defaultQuantity: it.defaultQuantity || 1,
      })),
      anchorProducts: (bundle.anchorProducts || []).map(
        (a) => a?._id || a,
      ),
    });
    setProductSearch("");
    setModalOpen(true);
  };

  const handleAddProductToKit = (prod) => {
    const pId = prod._id;
    if (form.items.some((it) => String(it.product) === String(pId))) {
      toast("Product is already in this kit");
      return;
    }
    setForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          product: pId,
          productName: prod.name,
          productPrice: Number(prod.discountPrice || prod.price || 0),
          roleLabel: prod.merchType || prod.kitType || "",
          isRequired: true,
          defaultQuantity: 1,
        },
      ],
      anchorProducts:
        prev.anchorProducts.length === 0 ? [pId] : prev.anchorProducts,
    }));
  };

  const handleRemoveKitItem = (pId) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.filter((it) => String(it.product) !== String(pId)),
      anchorProducts: prev.anchorProducts.filter(
        (a) => String(a) !== String(pId),
      ),
    }));
  };

  const handleKitItemChange = (pId, field, value) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((it) =>
        String(it.product) === String(pId) ? { ...it, [field]: value } : it,
      ),
    }));
  };

  const toggleAnchorProduct = (pId) => {
    setForm((prev) => {
      const exists = prev.anchorProducts.some((a) => String(a) === String(pId));
      return {
        ...prev,
        anchorProducts: exists
          ? prev.anchorProducts.filter((a) => String(a) !== String(pId))
          : [...prev.anchorProducts, pId],
      };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error("Bundle title is required");
      return;
    }
    if (form.items.length < 2) {
      toast.error("Add at least 2 products to the kit bundle");
      return;
    }

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      sport: form.sport.trim(),
      league: form.league.trim(),
      team: form.team.trim(),
      bannerImage: form.bannerImage.trim(),
      discountType: form.discountType,
      discountValue: Number(form.discountValue || 0),
      minItemsForDiscount: Math.max(2, Number(form.minItemsForDiscount || 2)),
      isActive: Boolean(form.isActive),
      validFrom: form.validFrom || null,
      validUntil: form.validUntil || null,
      items: form.items.map((it) => ({
        product: it.product,
        roleLabel: it.roleLabel || "",
        isRequired: it.isRequired !== false,
        defaultQuantity: Math.max(1, Number(it.defaultQuantity || 1)),
      })),
      anchorProducts: form.anchorProducts,
    };

    try {
      setSaving(true);
      if (editingId) {
        await api.put(`/bundles/${editingId}`, payload);
        toast.success("Kit bundle updated");
      } else {
        await api.post("/bundles", payload);
        toast.success("Kit bundle created");
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save kit bundle");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (bundle) => {
    try {
      await api.put(`/bundles/${bundle._id}`, { isActive: !bundle.isActive });
      toast.success(
        bundle.isActive ? "Kit bundle deactivated" : "Kit bundle activated",
      );
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update status");
    }
  };

  const handleDelete = async (bundle) => {
    if (!window.confirm(`Delete "${bundle.title}"?`)) return;
    try {
      await api.delete(`/bundles/${bundle._id}`);
      toast.success("Kit bundle deleted");
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete bundle");
    }
  };

  return (
    <div className="kit-bundles-page">
      <div className="kit-bundles-header">
        <div>
          <h1>Complete the Kit Bundles</h1>
          <p>Curate multi-item sport &amp; matchday kits with bundle savings</p>
        </div>
        <button
          type="button"
          className="kit-primary-btn"
          onClick={openCreateModal}
        >
          <MdAdd /> Create Kit Bundle
        </button>
      </div>

      <div className="kit-bundles-toolbar">
        <div className="kit-search-box">
          <MdSearch />
          <input
            type="text"
            placeholder="Search bundles by title, sport, league, or team..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <span className="kit-count-pill">
          {filteredBundles.length} Bundle{filteredBundles.length === 1 ? "" : "s"}
        </span>
      </div>

      {loading ? (
        <div className="kit-empty-state">Loading kit bundles...</div>
      ) : filteredBundles.length === 0 ? (
        <div className="kit-empty-state">
          <MdLayers size={36} />
          <p>No kit bundles found. Create your first "Complete the Kit" bundle!</p>
        </div>
      ) : (
        <div className="kit-bundles-grid">
          {filteredBundles.map((b) => (
            <div className="kit-bundle-card" key={b._id}>
              <div className="kit-bundle-card-top">
                <div>
                  <h3>{b.title}</h3>
                  <div className="kit-bundle-tags">
                    {b.sport && <span>{b.sport}</span>}
                    {b.league && <span>{b.league}</span>}
                    {b.team && <span>{b.team}</span>}
                  </div>
                </div>
                <button
                  type="button"
                  className={`kit-status-badge ${b.isActive ? "active" : "inactive"}`}
                  onClick={() => handleToggleActive(b)}
                  title="Click to toggle active status"
                >
                  {b.isActive ? "Active" : "Inactive"}
                </button>
              </div>

              <div className="kit-discount-pill">
                {b.discountType === "flat"
                  ? `Flat ₹${Number(b.discountValue || 0).toLocaleString("en-IN")} OFF`
                  : `${b.discountValue}% OFF`}{" "}
                • Min {b.minItemsForDiscount || 2} items
              </div>

              <div className="kit-bundle-items-preview">
                {(b.items || []).map((it, idx) => (
                  <div className="kit-preview-row" key={idx}>
                    <span>
                      {it.roleLabel ? `[${it.roleLabel}] ` : ""}
                      {it.product?.name || "Deleted product"}
                    </span>
                    <strong>
                      ₹{Number(it.product?.discountPrice || it.product?.price || 0).toLocaleString("en-IN")}
                    </strong>
                  </div>
                ))}
              </div>

              <div className="kit-bundle-card-actions">
                <button
                  type="button"
                  className="kit-edit-btn"
                  onClick={() => openEditModal(b)}
                >
                  <MdEdit /> Edit
                </button>
                <button
                  type="button"
                  className="kit-delete-btn"
                  onClick={() => handleDelete(b)}
                >
                  <MdDelete /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="kit-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="kit-modal" onClick={(e) => e.stopPropagation()}>
            <div className="kit-modal-header">
              <h2>{editingId ? "Edit Kit Bundle" : "Create Kit Bundle"}</h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <MdClose size={20} />
              </button>
            </div>

            <form className="kit-modal-body" onSubmit={handleSave}>
              <div className="kit-form-grid">
                <div className="kit-form-field full">
                  <label>Bundle Title *</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. Arsenal Matchday Complete Kit"
                  />
                </div>

                <div className="kit-form-field">
                  <label>Sport</label>
                  <input
                    type="text"
                    value={form.sport}
                    onChange={(e) => setForm({ ...form, sport: e.target.value })}
                    placeholder="e.g. Football, Cricket, Running"
                  />
                </div>

                <div className="kit-form-field">
                  <label>League</label>
                  <input
                    type="text"
                    value={form.league}
                    onChange={(e) => setForm({ ...form, league: e.target.value })}
                    placeholder="e.g. Premier League, IPL"
                  />
                </div>

                <div className="kit-form-field">
                  <label>Team</label>
                  <input
                    type="text"
                    value={form.team}
                    onChange={(e) => setForm({ ...form, team: e.target.value })}
                    placeholder="e.g. Arsenal, CSK"
                  />
                </div>

                <div className="kit-form-field">
                  <label>Discount Type</label>
                  <select
                    value={form.discountType}
                    onChange={(e) =>
                      setForm({ ...form, discountType: e.target.value })
                    }
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="flat">Flat Amount (₹)</option>
                  </select>
                </div>

                <div className="kit-form-field">
                  <label>
                    Discount Value ({form.discountType === "flat" ? "₹" : "%"})
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={form.discountType === "percentage" ? 80 : undefined}
                    value={form.discountValue}
                    onChange={(e) =>
                      setForm({ ...form, discountValue: e.target.value })
                    }
                  />
                </div>

                <div className="kit-form-field">
                  <label>Min Items For Discount</label>
                  <input
                    type="number"
                    min="2"
                    value={form.minItemsForDiscount}
                    onChange={(e) =>
                      setForm({ ...form, minItemsForDiscount: e.target.value })
                    }
                  />
                </div>

                <div className="kit-form-field">
                  <label>Valid From (Optional)</label>
                  <input
                    type="date"
                    value={form.validFrom}
                    onChange={(e) =>
                      setForm({ ...form, validFrom: e.target.value })
                    }
                  />
                </div>

                <div className="kit-form-field">
                  <label>Valid Until (Optional)</label>
                  <input
                    type="date"
                    value={form.validUntil}
                    onChange={(e) =>
                      setForm({ ...form, validUntil: e.target.value })
                    }
                  />
                </div>

                <div className="kit-form-field full">
                  <label className="kit-checkbox-label">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) =>
                        setForm({ ...form, isActive: e.target.checked })
                      }
                    />
                    Bundle Active on Storefront
                  </label>
                </div>
              </div>

              <div className="kit-picker-section">
                <h3>1. Add Products to Kit ({form.items.length} selected)</h3>
                <input
                  type="text"
                  className="kit-picker-search"
                  placeholder="Search products to add..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                />
                <div className="kit-picker-list">
                  {pickerProducts.map((p) => {
                    const added = form.items.some(
                      (it) => String(it.product) === String(p._id),
                    );
                    return (
                      <div className="kit-picker-row" key={p._id}>
                        <div>
                          <strong>{p.name}</strong>
                          <span>
                            ₹{Number(p.discountPrice || p.price || 0).toLocaleString("en-IN")}
                            {p.team ? ` • ${p.team}` : ""}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={added}
                          onClick={() => handleAddProductToKit(p)}
                        >
                          {added ? "Added" : "+ Add"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {form.items.length > 0 && (
                <div className="kit-selected-section">
                  <h3>2. Configure Kit Items &amp; Anchor Pages</h3>
                  {form.items.map((it) => {
                    const isAnchor = form.anchorProducts.some(
                      (a) => String(a) === String(it.product),
                    );
                    return (
                      <div className="kit-selected-row" key={it.product}>
                        <div className="kit-selected-name">
                          <strong>{it.productName}</strong>
                          <small>₹{it.productPrice.toLocaleString("en-IN")}</small>
                        </div>
                        <input
                          type="text"
                          placeholder="Role (e.g. Jersey)"
                          value={it.roleLabel}
                          onChange={(e) =>
                            handleKitItemChange(
                              it.product,
                              "roleLabel",
                              e.target.value,
                            )
                          }
                        />
                        <label className="kit-checkbox-label">
                          <input
                            type="checkbox"
                            checked={it.isRequired}
                            onChange={(e) =>
                              handleKitItemChange(
                                it.product,
                                "isRequired",
                                e.target.checked,
                              )
                            }
                          />
                          Required
                        </label>
                        <label className="kit-checkbox-label">
                          <input
                            type="checkbox"
                            checked={isAnchor}
                            onChange={() => toggleAnchorProduct(it.product)}
                          />
                          Show on PDP
                        </label>
                        <button
                          type="button"
                          className="kit-remove-item-btn"
                          onClick={() => handleRemoveKitItem(it.product)}
                        >
                          <MdDelete />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="kit-modal-footer">
                <button
                  type="button"
                  className="kit-secondary-btn"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="kit-primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Update Kit Bundle"
                      : "Create Kit Bundle"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default KitBundles;
