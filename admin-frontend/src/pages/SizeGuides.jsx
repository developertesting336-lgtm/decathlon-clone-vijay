import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  MdAdd,
  MdArrowDownward,
  MdArrowUpward,
  MdChevronLeft,
  MdChevronRight,
  MdDeleteOutline,
  MdEdit,
  MdRefresh,
  MdSearch,
  MdUnfoldMore,
  MdWarning,
} from "react-icons/md";
import toast from "react-hot-toast";
import api from "../api/axios";
import "../styles/AdminExtras.css";

const EMPTY_FORM = {
  name: "",
  category: "",
  gender: "Unisex",
  description: "",
  measurementsJson: JSON.stringify([{ size: "S", chest: "36", waist: "30" }], null, 2),
  isActive: true,
};

const SizeGuides = () => {
  const [guides, setGuides] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [genderFilter, setGenderFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortConfig, setSortConfig] = useState({ key: "name", direction: "asc" });
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [guidesRes, catsRes] = await Promise.all([
        api.get("/size-guides?all=true"),
        api.get("/categories"),
      ]);
      setGuides(guidesRes.data?.sizeGuides || []);
      setCategories(catsRes.data?.categories || []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load size guides");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const categoryOptions = useMemo(() => {
    const map = new Map();
    categories.forEach((c) => {
      if (c?._id && c?.name) map.set(c._id.toString(), c.name);
    });
    guides.forEach((g) => {
      const id = g.category?._id || g.category;
      const name = g.category?.name;
      if (id && name && !map.has(id.toString())) {
        map.set(id.toString(), name);
      }
    });
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [categories, guides]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guides.filter((g) => {
      if (categoryFilter !== "all") {
        const catId = (g.category?._id || g.category || "").toString();
        if (categoryFilter === "general") {
          if (catId) return false;
        } else if (catId !== categoryFilter) {
          return false;
        }
      }
      if (genderFilter !== "all" && (g.gender || "Unisex") !== genderFilter) {
        return false;
      }
      if (statusFilter === "active" && g.isActive === false) return false;
      if (statusFilter === "inactive" && g.isActive !== false) return false;

      if (!q) return true;
      return (
        (g.name || "").toLowerCase().includes(q) ||
        (g.category?.name || "").toLowerCase().includes(q) ||
        (g.gender || "").toLowerCase().includes(q)
      );
    });
  }, [guides, search, categoryFilter, genderFilter, statusFilter]);

  const handleSort = (key) => {
    setSortConfig((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === "asc" ? "desc" : "asc" }
        : { key, direction: "asc" }
    );
  };

  const renderSortIcon = (key) => {
    if (sortConfig.key !== key) return <MdUnfoldMore className="sg-sort-icon idle" />;
    return sortConfig.direction === "asc" ? (
      <MdArrowUpward className="sg-sort-icon active" />
    ) : (
      <MdArrowDownward className="sg-sort-icon active" />
    );
  };

  const sorted = useMemo(() => {
    const dir = sortConfig.direction === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortConfig.key === "category") {
        return (a.category?.name || "General").localeCompare(b.category?.name || "General") * dir;
      }
      if (sortConfig.key === "gender") {
        return (a.gender || "Unisex").localeCompare(b.gender || "Unisex") * dir;
      }
      if (sortConfig.key === "status") {
        return (Number(b.isActive !== false) - Number(a.isActive !== false)) * dir;
      }
      return (a.name || "").localeCompare(b.name || "") * dir;
    });
  }, [filtered, sortConfig]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, categoryFilter, genderFilter, statusFilter, pageSize, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const paginatedGuides = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sorted.slice(start, start + pageSize);
  }, [sorted, currentPage, pageSize]);

  const clearFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setGenderFilter("all");
    setStatusFilter("all");
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (guide) => {
    setEditingId(guide._id);
    setForm({
      name: guide.name || "",
      category: guide.category?._id || guide.category || "",
      gender: guide.gender || "Unisex",
      description: guide.description || "",
      measurementsJson: JSON.stringify(guide.measurements || [], null, 2),
      isActive: guide.isActive !== false,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Name is required");
      return;
    }
    let measurements;
    try {
      measurements = JSON.parse(form.measurementsJson);
      if (!Array.isArray(measurements) || measurements.length === 0) {
        toast.error("Measurements must be a non-empty JSON array");
        return;
      }
    } catch {
      toast.error("Measurements JSON is invalid");
      return;
    }

    try {
      setSaving(true);
      const payload = {
        name: form.name.trim(),
        category: form.category || null,
        gender: form.gender,
        description: form.description.trim(),
        measurements,
        isActive: form.isActive,
      };
      if (editingId) {
        await api.put(`/size-guides/${editingId}`, payload);
        toast.success("Size guide updated");
      } else {
        await api.post("/size-guides", payload);
        toast.success("Size guide created");
      }
      setModalOpen(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save size guide");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await api.delete(`/size-guides/${deleteTarget._id}`);
      toast.success("Size guide deleted");
      setDeleteTarget(null);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete size guide");
    } finally {
      setDeleting(false);
    }
  };

  const hasActiveFilters =
    search.trim() !== "" ||
    categoryFilter !== "all" ||
    genderFilter !== "all" ||
    statusFilter !== "all";

  return (
    <div className="admin-extras-page">
      <div className="extras-header">
        <div>
          <h1>Size Guides</h1>
          <p>{guides.length} size charts configured for storefront categories</p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button type="button" className="extras-btn-secondary" onClick={fetchData}>
            <MdRefresh /> Refresh
          </button>
          <button type="button" className="extras-btn-primary" onClick={openCreate}>
            <MdAdd /> Add Size Guide
          </button>
        </div>
      </div>

      <div className="extras-toolbar sg-toolbar">
        <div className="sg-search-wrap">
          <MdSearch />
          <input
            type="text"
            className="extras-input"
            placeholder="Search by guide name, category, or gender..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="extras-select"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
        >
          <option value="all">All Categories</option>
          <option value="general">General / Unassigned</option>
          {categoryOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          className="extras-select"
          value={genderFilter}
          onChange={(e) => setGenderFilter(e.target.value)}
          aria-label="Filter by gender"
        >
          <option value="all">All Genders</option>
          <option value="Unisex">Unisex</option>
          <option value="Men">Men</option>
          <option value="Women">Women</option>
          <option value="Kids">Kids</option>
          <option value="All">All</option>
        </select>

        <select
          className="extras-select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>

        {hasActiveFilters && (
          <button
            type="button"
            className="extras-btn-secondary"
            onClick={clearFilters}
          >
            Clear Filters
          </button>
        )}
      </div>

      <div className="extras-card">
        <div className="extras-table-wrap">
          {loading ? (
            <div className="extras-empty">Loading size guides...</div>
          ) : sorted.length === 0 ? (
            <div className="extras-empty">
              <p style={{ margin: "0 0 10px" }}>No size guides match your filters.</p>
              {hasActiveFilters && (
                <button
                  type="button"
                  className="extras-btn-secondary"
                  onClick={clearFilters}
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <table className="extras-table">
              <thead>
                <tr>
                  <th className="sg-sortable-th" onClick={() => handleSort("name")}>
                    <span className="sg-th-wrap">Name {renderSortIcon("name")}</span>
                  </th>
                  <th className="sg-sortable-th" onClick={() => handleSort("category")}>
                    <span className="sg-th-wrap">Category {renderSortIcon("category")}</span>
                  </th>
                  <th className="sg-sortable-th" onClick={() => handleSort("gender")}>
                    <span className="sg-th-wrap">Gender {renderSortIcon("gender")}</span>
                  </th>
                  <th>Sizes</th>
                  <th className="sg-sortable-th" onClick={() => handleSort("status")}>
                    <span className="sg-th-wrap">Status {renderSortIcon("status")}</span>
                  </th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedGuides.map((g) => (
                  <tr key={g._id}>
                    <td>
                      <strong>{g.name}</strong>
                      {g.description && (
                        <div style={{ color: "#64748b", fontSize: 12 }}>{g.description}</div>
                      )}
                    </td>
                    <td>{g.category?.name || "General"}</td>
                    <td>{g.gender || "Unisex"}</td>
                    <td>
                      {g.measurements && g.measurements.length > 0 ? (
                        <div className="sg-size-pills">
                          {g.measurements.map((m, idx) => (
                            <span key={`${m.size}-${idx}`} className="sg-size-pill">
                              {m.size}
                            </span>
                          ))}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <span className={`extras-badge ${g.isActive ? "green" : "gray"}`}>
                        {g.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <div className="sg-actions-cell">
                        <button
                          type="button"
                          className="extras-btn-secondary"
                          onClick={() => openEdit(g)}
                        >
                          <MdEdit /> Edit
                        </button>
                        <button
                          type="button"
                          className="sg-btn-icon-delete"
                          title="Delete size guide"
                          onClick={() => setDeleteTarget(g)}
                        >
                          <MdDeleteOutline />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* PAGINATION */}
        {!loading && sorted.length > 0 && (
          <div className="sg-pagination">
            <div className="sg-pagination-summary">
              <span>
                Showing <strong>{(currentPage - 1) * pageSize + 1}</strong>–
                <strong>{Math.min(currentPage * pageSize, sorted.length)}</strong> of{" "}
                <strong>{sorted.length}</strong> size charts
              </span>
              <label className="sg-size-select">
                <span>Per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </label>
            </div>

            {totalPages > 1 && (
              <div className="sg-pagination-controls">
                <button
                  type="button"
                  className="sg-page-btn"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  title="Previous Page"
                >
                  <MdChevronLeft />
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter(
                    (page) =>
                      page === 1 ||
                      page === totalPages ||
                      Math.abs(page - currentPage) <= 1
                  )
                  .reduce((acc, page, idx, arr) => {
                    if (idx > 0 && page - arr[idx - 1] > 1) {
                      acc.push(`ellipsis-${page}`);
                    }
                    acc.push(page);
                    return acc;
                  }, [])
                  .map((item) =>
                    typeof item === "string" ? (
                      <span key={item} className="sg-page-ellipsis">
                        …
                      </span>
                    ) : (
                      <button
                        type="button"
                        key={item}
                        className={`sg-page-btn ${currentPage === item ? "active" : ""}`}
                        onClick={() => setCurrentPage(item)}
                      >
                        {item}
                      </button>
                    )
                  )}

                <button
                  type="button"
                  className="sg-page-btn"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  title="Next Page"
                >
                  <MdChevronRight />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* CREATE / EDIT MODAL */}
      {modalOpen && (
        <div className="extras-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="extras-modal" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: 0 }}>{editingId ? "Edit Size Guide" : "New Size Guide"}</h2>
            <form className="extras-form-grid" onSubmit={handleSave}>
              <label>
                Guide Name
                <input
                  className="extras-input"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </label>

              <label>
                Category
                <select
                  className="extras-select"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  <option value="">General / Unassigned</option>
                  {categories.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Gender
                <select
                  className="extras-select"
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                >
                  <option value="Unisex">Unisex</option>
                  <option value="Men">Men</option>
                  <option value="Women">Women</option>
                  <option value="Kids">Kids</option>
                  <option value="All">All</option>
                </select>
              </label>

              <label>
                Description
                <input
                  className="extras-input"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </label>

              <label>
                Measurements (JSON Array)
                <textarea
                  rows={6}
                  className="extras-textarea"
                  value={form.measurementsJson}
                  onChange={(e) => setForm({ ...form, measurementsJson: e.target.value })}
                />
              </label>

              <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                />
                Active
              </label>

              <div className="extras-modal-actions">
                <button
                  type="button"
                  className="extras-btn-secondary"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="extras-btn-primary" disabled={saving}>
                  {saving ? "Saving..." : "Save Size Guide"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div
          className="extras-modal-backdrop"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="extras-modal"
            style={{ maxWidth: 420 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#dc2626" }}>
              <MdWarning size={24} />
              <h3 style={{ margin: 0, color: "#0f172a" }}>Delete Size Guide</h3>
            </div>
            <p style={{ color: "#475569", fontSize: 14, margin: "12px 0 20px" }}>
              Are you sure you want to delete{" "}
              <strong>{deleteTarget.name}</strong>? This action cannot be undone.
            </p>
            <div className="extras-modal-actions">
              <button
                type="button"
                className="extras-btn-secondary"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="extras-btn-danger"
                style={{ padding: "8px 16px" }}
                disabled={deleting}
                onClick={confirmDelete}
              >
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SizeGuides;
