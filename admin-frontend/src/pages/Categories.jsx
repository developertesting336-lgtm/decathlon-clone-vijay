import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  MdAdd,
  MdArrowDownward,
  MdArrowUpward,
  MdEdit,
  MdDelete,
  MdDragIndicator,
  MdRefresh,
  MdClose,
  MdSearch,
  MdChevronLeft,
  MdChevronRight,
  MdUnfoldMore,
} from "react-icons/md";
import toast from "react-hot-toast";
import api from "../api/axios";
import socket from "../socket/socket";
import { getPaginationRange } from "../utils/pagination";
import { getCurrentAdminUser, hasPermission } from "../utils/rbac";
import "../styles/Categories.css";

const CATEGORIES_PER_PAGE = 50;

const Categories = () => {
  const navigate = useNavigate();
  const currentUser = getCurrentAdminUser();
  const canCreate = hasPermission(currentUser, "categories", "create");
  const canEdit = hasPermission(currentUser, "categories", "edit");
  const canDelete = hasPermission(currentUser, "categories", "delete");
  const canReorder = hasPermission(currentUser, "categories", "reorder");

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const [sortBy, setSortBy] = useState("");
  const [sortOrder, setSortOrder] = useState("desc");

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkAction, setBulkAction] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

  const [draggedId, setDraggedId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);

  const [deleteModal, setDeleteModal] = useState({
    open: false,
    type: "single",
    id: null,
    name: "",
  });

  const [togglingId, setTogglingId] = useState(null);

  const handleToggleActive = async (category) => {
    const currentActive = category.isActive !== false;
    const newActive = !currentActive;

    setCategories((prev) =>
      prev.map((c) =>
        c._id === category._id ? { ...c, isActive: newActive } : c
      )
    );

    try {
      setTogglingId(category._id);
      await api.put(`/categories/${category._id}`, {
        isActive: newActive,
      });
      toast.success(
        `Category '${category.name}' ${newActive ? "activated" : "deactivated"}`
      );
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Failed to update category status"
      );
      setCategories((prev) =>
        prev.map((c) =>
          c._id === category._id ? { ...c, isActive: currentActive } : c
        )
      );
    } finally {
      setTogglingId(null);
    }
  };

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

  const fetchCategories = async () => {
    try {
      setLoading(true);
      const response = await api.get("/categories");
      setCategories(response.data.categories || []);
      setCurrentPage(1);
      setSelectedIds([]);
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to load categories");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();

    const handleCategoryRealtime = () => {
      fetchCategories();
    };

    socket.on("category_created", handleCategoryRealtime);
    socket.on("category_updated", handleCategoryRealtime);
    socket.on("category_deleted", handleCategoryRealtime);
    socket.on("category_reordered", handleCategoryRealtime);
    socket.on("categories_updated", handleCategoryRealtime);

    return () => {
      socket.off("category_created", handleCategoryRealtime);
      socket.off("category_updated", handleCategoryRealtime);
      socket.off("category_deleted", handleCategoryRealtime);
      socket.off("category_reordered", handleCategoryRealtime);
      socket.off("categories_updated", handleCategoryRealtime);
    };
  }, []);

  const filteredCategories = useMemo(() => {
    const value = search.trim().toLowerCase();
    if (!value) return categories;

    return categories.filter(
      (category) =>
        category.name?.toLowerCase().includes(value) ||
        category.slug?.toLowerCase().includes(value) ||
        category.subcategory?.toLowerCase().includes(value) ||
        category.parentCategory?.name?.toLowerCase().includes(value)
    );
  }, [categories, search]);

  const sortedCategories = useMemo(() => {
    if (!sortBy) return filteredCategories;
    const copy = [...filteredCategories];
    copy.sort((a, b) => {
      if (sortBy === "productsCount") {
        const valA = Number(a.productsCount || 0);
        const valB = Number(b.productsCount || 0);
        return sortOrder === "asc" ? valA - valB : valB - valA;
      }
      if (sortBy === "name") {
        const cmp = (a.name || "").localeCompare(b.name || "");
        return sortOrder === "asc" ? cmp : -cmp;
      }
      return 0;
    });
    return copy;
  }, [filteredCategories, sortBy, sortOrder]);

  useEffect(() => {
    setCurrentPage(1);
    setSelectedIds([]);
  }, [search, sortBy, sortOrder]);

  const totalPages = Math.ceil(sortedCategories.length / CATEGORIES_PER_PAGE);

  const paginatedCategories = useMemo(() => {
    const start = (currentPage - 1) * CATEGORIES_PER_PAGE;
    const end = start + CATEGORIES_PER_PAGE;
    return sortedCategories.slice(start, end);
  }, [sortedCategories, currentPage]);

  const handlePageChange = (page) => {
    if (page < 1 || page > totalPages) return;
    setCurrentPage(page);
  };

  const handleSort = (column) => {
    if (sortBy === column) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortOrder(column === "productsCount" ? "desc" : "asc");
    }
  };

  const renderSortIcon = (column) => {
    if (sortBy !== column) return <MdUnfoldMore size={15} />;
    return sortOrder === "asc" ? (
      <MdArrowUpward size={14} />
    ) : (
      <MdArrowDownward size={14} />
    );
  };

  const allSelected =
    paginatedCategories.length > 0 &&
    paginatedCategories.every((c) => selectedIds.includes(c._id));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(paginatedCategories.map((c) => c._id));
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkApply = async () => {
    if (!bulkAction || selectedIds.length === 0) return;

    if (bulkAction === "delete") {
      setDeleteModal({
        open: true,
        type: "bulk",
        id: null,
        name: `${selectedIds.length} selected category(ies)`,
      });
      return;
    }

    try {
      setBulkBusy(true);
      const res = await api.post("/categories/bulk", {
        categoryIds: selectedIds,
        action: bulkAction,
      });
      toast.success(res.data?.message || "Bulk action completed");
      setBulkAction("");
      setSelectedIds([]);
      await fetchCategories();
    } catch (error) {
      toast.error(error.response?.data?.message || "Bulk action failed");
    } finally {
      setBulkBusy(false);
    }
  };

  const handleDragStart = (id) => {
    setDraggedId(id);
  };

  const handleDragOver = (e, targetId) => {
    e.preventDefault();
    if (targetId !== dragOverId) {
      setDragOverId(targetId);
    }
  };

  const handleDrop = async (targetId) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }

    const fromIndex = categories.findIndex((c) => c._id === draggedId);
    const toIndex = categories.findIndex((c) => c._id === targetId);
    if (fromIndex === -1 || toIndex === -1) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }

    const reordered = [...categories];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);

    setCategories(reordered);
    setDraggedId(null);
    setDragOverId(null);

    try {
      await api.put("/categories/reorder", {
        orderedIds: reordered.map((c) => c._id),
      });
      toast.success("Category order saved");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to save order");
      fetchCategories();
    }
  };

  const openDeleteModal = (category) => {
    setDeleteModal({
      open: true,
      type: "single",
      id: category._id,
      name: category.name,
    });
  };

  const closeDeleteModal = () => {
    setDeleteModal({
      open: false,
      type: "single",
      id: null,
      name: "",
    });
  };

  const handleDelete = async () => {
    try {
      setBulkBusy(true);
      if (deleteModal.type === "bulk") {
        const res = await api.post("/categories/bulk", {
          categoryIds: selectedIds,
          action: "delete",
        });
        setSelectedIds([]);
        closeDeleteModal();
        toast.success(res.data?.message || "Selected categories deleted");
        await fetchCategories();
      } else {
        await api.delete(`/categories/${deleteModal.id}`);
        setCategories((prev) =>
          prev.filter((category) => category._id !== deleteModal.id)
        );
        closeDeleteModal();
        toast.success("Category deleted successfully");
      }
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Failed to delete category(ies)"
      );
    } finally {
      setBulkBusy(false);
    }
  };

  if (loading) {
    return <div className="categories-loading">Loading categories...</div>;
  }

  const canDragReorder = canReorder && !search.trim() && !sortBy;

  return (
    <>
      <div className="categories-page">
        <div className="categories-header">
          <div>
            <h1>Categories</h1>
            <p>Manage product categories, hierarchy, and navigation order</p>
          </div>

          <div className="categories-header-actions">
            <button
              type="button"
              className="refresh-category-btn"
              onClick={fetchCategories}
            >
              <MdRefresh />
              Refresh
            </button>

            {canCreate && (
              <button
                type="button"
                className="add-category-btn"
                onClick={() => navigate("/categories/add")}
              >
                <MdAdd />
                Add Category
              </button>
            )}
          </div>
        </div>

        <div className="categories-toolbar">
          <div className="categories-search">
            <MdSearch />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search categories, slugs, or collections..."
            />
            {search && (
              <button
                type="button"
                className="clear-category-search"
                onClick={() => setSearch("")}
              >
                <MdClose />
              </button>
            )}
          </div>

          <span className="categories-count">
            {sortedCategories.length} categor
            {sortedCategories.length === 1 ? "y" : "ies"}
          </span>
        </div>

        {(canEdit || canDelete) && selectedIds.length > 0 && (
          <div className="categories-bulk-bar">
            <span style={{ fontWeight: 600, fontSize: 13.5, color: "#1e3a8a" }}>
              {selectedIds.length} category(ies) selected
            </span>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <select
                className="extras-select"
                value={bulkAction}
                onChange={(e) => setBulkAction(e.target.value)}
                disabled={bulkBusy}
              >
                <option value="">Bulk Actions...</option>
                {canEdit && <option value="activate">Bulk Activate</option>}
                {canEdit && <option value="hide">Bulk Hide / Deactivate</option>}
                {canDelete && <option value="delete">Bulk Delete</option>}
              </select>
              <button
                type="button"
                className="add-category-btn"
                style={{ height: 36, padding: "0 14px" }}
                disabled={!bulkAction || bulkBusy}
                onClick={handleBulkApply}
              >
                {bulkBusy ? "Applying..." : "Apply"}
              </button>
              <button
                type="button"
                className="refresh-category-btn"
                style={{ height: 36 }}
                disabled={bulkBusy}
                onClick={() => setSelectedIds([])}
              >
                Clear
              </button>
            </div>
          </div>
        )}

        <div className="categories-list-wrapper">
          <table className="categories-table">
            <thead>
              <tr>
                <th style={{ width: 38 }}>
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    aria-label="Select all categories"
                  />
                </th>
                <th style={{ width: 42 }} title="Drag rows to reorder">
                  Order
                </th>
                <th>Image</th>
                <th>
                  <button
                    type="button"
                    className="categories-sort-btn"
                    onClick={() => handleSort("name")}
                  >
                    Category Name {renderSortIcon("name")}
                  </button>
                </th>
                <th>Slug</th>
                <th>Parent / Collection</th>
                <th>Status</th>
                <th>
                  <button
                    type="button"
                    className="categories-sort-btn"
                    onClick={() => handleSort("productsCount")}
                  >
                    Products Count {renderSortIcon("productsCount")}
                  </button>
                </th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {paginatedCategories.length === 0 ? (
                <tr>
                  <td colSpan="9" className="empty-category">
                    {search
                      ? "No categories match your search"
                      : "No categories found"}
                  </td>
                </tr>
              ) : (
                paginatedCategories.map((category) => {
                  const imageUrl = getImageUrl(category.image);
                  const subCount = Array.isArray(category.subcategories)
                    ? category.subcategories.length
                    : 0;

                  return (
                    <tr
                      key={category._id}
                      draggable={canDragReorder}
                      onDragStart={() => handleDragStart(category._id)}
                      onDragOver={(e) => handleDragOver(e, category._id)}
                      onDrop={() => handleDrop(category._id)}
                      onDragEnd={() => {
                        setDraggedId(null);
                        setDragOverId(null);
                      }}
                      className={`${
                        draggedId === category._id ? "dragging-row" : ""
                      } ${
                        dragOverId === category._id ? "drag-over-row" : ""
                      }`}
                    >
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(category._id)}
                          onChange={() => toggleSelectOne(category._id)}
                          aria-label={`Select ${category.name}`}
                        />
                      </td>

                      <td>
                        <span
                          className="category-drag-handle"
                          title={
                            canDragReorder
                              ? "Drag to reorder"
                              : "Clear search/sort to drag reorder"
                          }
                        >
                          <MdDragIndicator size={20} />
                        </span>
                      </td>

                      <td>
                        <div className="category-list-image">
                          {imageUrl ? (
                            <img
                              src={imageUrl}
                              alt={category.name}
                              onError={(e) => {
                                e.currentTarget.style.display = "none";
                                const fallback =
                                  e.currentTarget.parentElement?.querySelector(
                                    ".category-list-no-image"
                                  );
                                if (fallback) {
                                  fallback.style.display = "flex";
                                }
                              }}
                            />
                          ) : null}

                          <div
                            className="category-list-no-image"
                            style={{ display: imageUrl ? "none" : "flex" }}
                          >
                            No Image
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="category-name-cell">
                          <strong>{category.name}</strong>
                          {category.parentCategory?.name && (
                            <span>Parent: {category.parentCategory.name}</span>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              className="category-add-sub-link"
                              onClick={() =>
                                navigate(`/categories/edit/${category._id}`)
                              }
                            >
                              {subCount > 0
                                ? `${subCount} subcategor${
                                    subCount === 1 ? "y" : "ies"
                                  } • Manage`
                                : "+ Add Subcategory"}
                            </button>
                          )}
                        </div>
                      </td>

                      <td>
                        <span
                          className="category-slug-code"
                          title={`/category/${category.slug || ""}`}
                        >
                          /{category.slug || ""}
                        </span>
                      </td>

                      <td>
                        {category.parentCategory?.name ? (
                          <span className="category-subcategory-badge">
                            {category.parentCategory.name}
                          </span>
                        ) : Array.isArray(category.tags) && category.tags.length > 0 ? (
                          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                            {category.tags.map((t, idx) => (
                              <span key={idx} className="category-subcategory-badge">
                                {t}
                              </span>
                            ))}
                          </div>
                        ) : category.subcategory ? (
                          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                            {category.subcategory
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean)
                              .map((t, idx) => (
                                <span key={idx} className="category-subcategory-badge">
                                  {t}
                                </span>
                              ))}
                          </div>
                        ) : (
                          <span className="category-no-subcategory">—</span>
                        )}
                      </td>

                      <td>
                        <button
                          type="button"
                          className={`category-status-btn ${
                            category.isActive !== false
                              ? "status-active"
                              : "status-inactive"
                          }`}
                          onClick={() => handleToggleActive(category)}
                          disabled={togglingId === category._id}
                          title={`Click to ${
                            category.isActive !== false
                              ? "deactivate"
                              : "activate"
                          } category`}
                        >
                          <span className="category-status-dot" />
                          <span>
                            {category.isActive !== false
                              ? "Active"
                              : "Inactive"}
                          </span>
                        </button>
                      </td>

                      <td>
                        <span className="products-count-badge">
                          {category.productsCount || 0}
                        </span>
                      </td>

                      <td>
                        <div className="category-actions">
                          {canEdit && (
                            <button
                              type="button"
                              className="category-edit-btn"
                              title="Edit Category & Subcategories"
                              onClick={() =>
                                navigate(`/categories/edit/${category._id}`)
                              }
                            >
                              <MdEdit />
                            </button>
                          )}

                          {canDelete && (
                            <button
                              type="button"
                              className="category-delete-btn"
                              title="Delete Category"
                              onClick={() => openDeleteModal(category)}
                            >
                              <MdDelete />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          {sortedCategories.length > 0 && (
            <div className="categories-pagination-wrap">
              <span className="categories-pagination-summary">
                Showing{" "}
                <strong>
                  {(currentPage - 1) * CATEGORIES_PER_PAGE + 1}
                </strong>
                –
                <strong>
                  {Math.min(
                    currentPage * CATEGORIES_PER_PAGE,
                    sortedCategories.length
                  )}
                </strong>{" "}
                of <strong>{sortedCategories.length}</strong> categories
              </span>

              {totalPages > 1 && (
                <div
                  className="categories-pagination"
                  style={{ padding: 0, borderTop: "none" }}
                >
                  <button
                    type="button"
                    className="pagination-arrow"
                    disabled={currentPage === 1}
                    onClick={() => handlePageChange(currentPage - 1)}
                    title="Previous Page"
                    aria-label="Previous Page"
                  >
                    <MdChevronLeft />
                  </button>

                  <div className="pagination-pages">
                    {getPaginationRange(currentPage, totalPages).map(
                      (item, index) => {
                        if (typeof item === "string") {
                          return (
                            <span
                              key={`dots-${index}`}
                              className="pagination-ellipsis"
                            >
                              ...
                            </span>
                          );
                        }
                        return (
                          <button
                            type="button"
                            key={item}
                            className={
                              currentPage === item
                                ? "pagination-page active"
                                : "pagination-page"
                            }
                            onClick={() => handlePageChange(item)}
                            aria-label={`Page ${item}`}
                            aria-current={
                              currentPage === item ? "page" : undefined
                            }
                          >
                            {item}
                          </button>
                        );
                      }
                    )}
                  </div>

                  <button
                    type="button"
                    className="pagination-arrow"
                    disabled={currentPage === totalPages}
                    onClick={() => handlePageChange(currentPage + 1)}
                    title="Next Page"
                    aria-label="Next Page"
                  >
                    <MdChevronRight />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {deleteModal.open && (
        <div
          className="category-delete-modal-overlay"
          onClick={closeDeleteModal}
        >
          <div
            className="category-delete-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="category-delete-modal-close"
              onClick={closeDeleteModal}
            >
              <MdClose />
            </button>

            <div className="category-delete-modal-icon">
              <MdDelete />
            </div>

            <h2>
              Delete{" "}
              {deleteModal.type === "bulk" ? "Selected Categories" : "Category"}
              ?
            </h2>

            <p>
              Are you sure you want to delete{" "}
              <strong>{deleteModal.name}</strong>?
            </p>

            <span className="category-delete-warning">
              This action cannot be undone.
            </span>

            <div className="category-delete-modal-actions">
              <button
                type="button"
                className="category-modal-cancel"
                disabled={bulkBusy}
                onClick={closeDeleteModal}
              >
                Cancel
              </button>

              <button
                type="button"
                className="category-modal-delete"
                disabled={bulkBusy}
                onClick={handleDelete}
              >
                {bulkBusy ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Categories;
