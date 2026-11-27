import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  MdAdd,
  MdArrowDownward,
  MdArrowUpward,
  MdEdit,
  MdDelete,
  MdFilterList,
  MdRefresh,
  MdClose,
  MdSearch,
  MdChevronLeft,
  MdChevronRight,
  MdUnfoldMore,
  MdVisibility,
} from "react-icons/md";
import toast from "react-hot-toast";
import api from "../api/axios";
import socket from "../socket/socket";
import { getPaginationRange } from "../utils/pagination";
import { getCurrentAdminUser, hasPermission } from "../utils/rbac";
import "../styles/Products.css";

const PRODUCTS_PER_PAGE = 50;

const Products = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUser = getCurrentAdminUser();
  const canCreate = hasPermission(currentUser, "products", "create");
  const canEdit = hasPermission(currentUser, "products", "edit");
  const canDelete = hasPermission(currentUser, "products", "delete");
  const canBulk = hasPermission(currentUser, "products", "bulk");

  const [products, setProducts] = useState([]);
  const [catalogCategories, setCatalogCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [subcategoryFilter, setSubcategoryFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState(
    () => searchParams.get("stock") || "all"
  );
  const [statusFilter, setStatusFilter] = useState("all");
  const [showMoreFilters, setShowMoreFilters] = useState(() =>
    Boolean(searchParams.get("stock"))
  );

  const [sortBy, setSortBy] = useState("");
  const [sortOrder, setSortOrder] = useState("asc");

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkAction, setBulkAction] = useState("");
  const [bulkStockValue, setBulkStockValue] = useState("");
  const [bulkCategoryValue, setBulkCategoryValue] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);

  const [deleteModal, setDeleteModal] = useState({
    open: false,
    type: "single",
    id: null,
    name: "",
  });

  useEffect(() => {
    const stockParam = searchParams.get("stock");
    if (stockParam && ["all", "low", "out", "in"].includes(stockParam)) {
      setStockFilter(stockParam);
      if (stockParam !== "all") {
        setShowMoreFilters(true);
      }
    }
  }, [searchParams]);

  const handleViewProduct = (product) => {
    const productId = product?._id || product?.id;
    if (!productId) {
      console.error("Product ID missing:", product);
      toast.error("Product ID is missing");
      return;
    }
    navigate(`/products/${productId}`);
  };

  const fetchProducts = async () => {
    try {
      setLoading(true);
      const response = await api.get("/products?admin=true&limit=1000");
      setProducts(response.data.products || []);
      setCurrentPage(1);
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to load products");
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const res = await api.get("/categories");
      const list = res.data?.categories || res.data || [];
      if (Array.isArray(list)) {
        setCatalogCategories(list);
      }
    } catch {
      // Non-critical
    }
  };

  useEffect(() => {
    fetchProducts();
    fetchCategories();

    const handleProductRealtime = () => {
      fetchProducts();
    };

    socket.on("product_created", handleProductRealtime);
    socket.on("product_updated", handleProductRealtime);
    socket.on("product_deleted", handleProductRealtime);
    socket.on("products_updated", handleProductRealtime);

    return () => {
      socket.off("product_created", handleProductRealtime);
      socket.off("product_updated", handleProductRealtime);
      socket.off("product_deleted", handleProductRealtime);
      socket.off("products_updated", handleProductRealtime);
    };
  }, []);

  const categoryOptions = useMemo(() => {
    const map = new Map();

    catalogCategories.forEach((cat) => {
      if (cat?._id && cat?.name) {
        map.set(cat._id, cat.name);
      }
    });

    products.forEach((product) => {
      if (Array.isArray(product.categories)) {
        product.categories.forEach((cat) => {
          if (cat?._id) {
            map.set(cat._id, cat.name);
          }
        });
      }
      if (product.category?._id) {
        map.set(product.category._id, product.category.name);
      }
    });

    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [products, catalogCategories]);

  const subcategoryOptions = useMemo(() => {
    const map = new Map();

    products.forEach((product) => {
      if (categoryFilter !== "all") {
        const belongsToCat =
          (Array.isArray(product.categories) &&
            product.categories.some(
              (c) => (c?._id || c) === categoryFilter
            )) ||
          product.category?._id === categoryFilter ||
          product.category === categoryFilter;

        if (!belongsToCat) return;
      }

      if (
        product.subcategory &&
        typeof product.subcategory === "string" &&
        product.subcategory.trim()
      ) {
        const sub = product.subcategory.trim();
        map.set(sub.toLowerCase(), sub);
      }
    });

    return Array.from(map.values()).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "accent" })
    );
  }, [products, categoryFilter]);

  const handleCategoryFilterChange = (val) => {
    setCategoryFilter(val);
    setSubcategoryFilter("all");
  };

  const filteredProducts = useMemo(() => {
    const value = search.trim().toLowerCase();

    return products.filter((product) => {
      const name = product.name?.toLowerCase() || "";
      const brand = product.brand?.toLowerCase() || "";
      const subcategory = product.subcategory?.toLowerCase() || "";
      const category = product.category?.name?.toLowerCase() || "";
      const allCategories = Array.isArray(product.categories)
        ? product.categories.map((c) => (c?.name || "").toLowerCase()).join(" ")
        : "";

      const matchesSearch =
        !value ||
        name.includes(value) ||
        brand.includes(value) ||
        subcategory.includes(value) ||
        category.includes(value) ||
        allCategories.includes(value);

      const matchesCategory =
        categoryFilter === "all" ||
        (Array.isArray(product.categories) &&
          product.categories.some((c) => (c._id || c) === categoryFilter)) ||
        product.category?._id === categoryFilter ||
        product.category === categoryFilter;

      const matchesSubcategory =
        subcategoryFilter === "all" ||
        (product.subcategory &&
          product.subcategory.trim().toLowerCase() ===
            subcategoryFilter.trim().toLowerCase());

      const derivedStatus =
        product.status || (product.isActive === false ? "draft" : "active");

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active"
          ? derivedStatus === "active" && product.isActive === true
          : statusFilter === "scheduled"
          ? derivedStatus === "scheduled"
          : statusFilter === "archived"
          ? derivedStatus === "archived"
          : derivedStatus === "draft" || product.isActive === false);

      const matchesStock =
        stockFilter === "all" ||
        (stockFilter === "low" && Number(product.stock ?? 0) <= 15) ||
        (stockFilter === "out" && Number(product.stock ?? 0) === 0) ||
        (stockFilter === "in" && Number(product.stock ?? 0) > 15);

      return (
        matchesSearch &&
        matchesCategory &&
        matchesSubcategory &&
        matchesStatus &&
        matchesStock
      );
    });
  }, [
    products,
    search,
    categoryFilter,
    subcategoryFilter,
    statusFilter,
    stockFilter,
  ]);

  const sortedProducts = useMemo(() => {
    if (!sortBy) return filteredProducts;
    const copy = [...filteredProducts];
    copy.sort((a, b) => {
      let valA = 0;
      let valB = 0;
      if (sortBy === "price") {
        valA = Number(a.discountPrice > 0 ? a.discountPrice : a.price) || 0;
        valB = Number(b.discountPrice > 0 ? b.discountPrice : b.price) || 0;
      } else if (sortBy === "stock") {
        valA = Number(a.stock ?? 0);
        valB = Number(b.stock ?? 0);
      }
      return sortOrder === "asc" ? valA - valB : valB - valA;
    });
    return copy;
  }, [filteredProducts, sortBy, sortOrder]);

  useEffect(() => {
    setCurrentPage(1);
    setSelectedIds([]);
  }, [
    search,
    categoryFilter,
    subcategoryFilter,
    statusFilter,
    stockFilter,
    sortBy,
    sortOrder,
  ]);

  const totalPages = Math.ceil(sortedProducts.length / PRODUCTS_PER_PAGE);

  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * PRODUCTS_PER_PAGE;
    const end = start + PRODUCTS_PER_PAGE;
    return sortedProducts.slice(start, end);
  }, [sortedProducts, currentPage]);

  const handlePageChange = (page) => {
    if (page < 1 || page > totalPages) return;
    setCurrentPage(page);
  };

  const clearFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setSubcategoryFilter("all");
    setStatusFilter("all");
    setStockFilter("all");
    if (searchParams.get("stock")) {
      setSearchParams({});
    }
    setCurrentPage(1);
  };

  const handleSort = (column) => {
    if (sortBy === column) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortOrder("asc");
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
    paginatedProducts.length > 0 &&
    paginatedProducts.every((p) => selectedIds.includes(p._id));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(paginatedProducts.map((p) => p._id));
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
        name: `${selectedIds.length} selected product(s)`,
      });
      return;
    }

    let value;
    if (bulkAction === "stock") {
      if (bulkStockValue === "" || Number(bulkStockValue) < 0) {
        toast.error("Please enter a valid non-negative stock number");
        return;
      }
      value = Number(bulkStockValue);
    } else if (bulkAction === "category") {
      if (!bulkCategoryValue) {
        toast.error("Please select a category to assign");
        return;
      }
      value = bulkCategoryValue;
    }

    try {
      setBulkBusy(true);
      const res = await api.post("/products/bulk", {
        productIds: selectedIds,
        action: bulkAction,
        value,
      });
      toast.success(res.data?.message || "Bulk update completed");
      setBulkAction("");
      setBulkStockValue("");
      setBulkCategoryValue("");
      setSelectedIds([]);
      await fetchProducts();
    } catch (error) {
      toast.error(error.response?.data?.message || "Bulk action failed");
    } finally {
      setBulkBusy(false);
    }
  };

  const handleQuickAssignCategory = async (productId, categoryId) => {
    if (!categoryId) return;
    try {
      await api.post("/products/bulk", {
        productIds: [productId],
        action: "category",
        value: categoryId,
      });
      toast.success("Category assigned");
      await fetchProducts();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to assign category");
    }
  };

  const openDeleteModal = (id, name) => {
    setDeleteModal({
      open: true,
      type: "single",
      id,
      name,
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
        const res = await api.post("/products/bulk", {
          productIds: selectedIds,
          action: "delete",
        });
        setSelectedIds([]);
        closeDeleteModal();
        toast.success(res.data?.message || "Selected products deleted");
        await fetchProducts();
      } else {
        await api.delete(`/products/${deleteModal.id}`);
        setProducts((prev) =>
          prev.filter((product) => product._id !== deleteModal.id)
        );
        closeDeleteModal();
        toast.success("Product deleted successfully");
      }
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Failed to delete product(s)"
      );
    } finally {
      setBulkBusy(false);
    }
  };

  const getProductImageUrl = (image) => {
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

  const extraFilterCount =
    (statusFilter !== "all" ? 1 : 0) + (stockFilter !== "all" ? 1 : 0);

  return (
    <>
      <div className="products-page">
        <div className="products-header">
          <div>
            <h1>Products</h1>
            <p>Manage all your products</p>
          </div>

          <div className="products-header-actions">
            <button
              type="button"
              className="refresh-btn"
              onClick={fetchProducts}
            >
              <MdRefresh />
              Refresh
            </button>

            {canCreate && (
              <button
                type="button"
                className="add-product-btn"
                onClick={() => navigate("/products/add")}
              >
                <MdAdd />
                Add Product
              </button>
            )}
          </div>
        </div>

        {/* PRIMARY TOOLBAR */}
        <div className="products-toolbar">
          <div className="products-search">
            <MdSearch />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products..."
            />
            {search && (
              <button
                type="button"
                className="clear-search-btn"
                onClick={() => setSearch("")}
              >
                <MdClose />
              </button>
            )}
          </div>

          <select
            className="products-filter"
            value={categoryFilter}
            onChange={(e) => handleCategoryFilterChange(e.target.value)}
          >
            <option value="all">All Categories</option>
            {categoryOptions.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>

          <select
            className="products-filter"
            value={subcategoryFilter}
            onChange={(e) => setSubcategoryFilter(e.target.value)}
          >
            <option value="all">All Subcategories</option>
            {subcategoryOptions.map((subcat) => (
              <option key={subcat} value={subcat}>
                {subcat}
              </option>
            ))}
          </select>

          <button
            type="button"
            className={`more-filters-btn ${
              showMoreFilters || extraFilterCount > 0 ? "active" : ""
            }`}
            onClick={() => setShowMoreFilters((prev) => !prev)}
          >
            <MdFilterList size={17} />
            More Filters
            {extraFilterCount > 0 && (
              <span className="more-filters-badge">{extraFilterCount}</span>
            )}
          </button>

          {(search ||
            categoryFilter !== "all" ||
            subcategoryFilter !== "all" ||
            statusFilter !== "all" ||
            stockFilter !== "all") && (
            <button
              type="button"
              className="clear-product-filters"
              onClick={clearFilters}
            >
              Clear
            </button>
          )}

          <span className="products-count">
            {sortedProducts.length} product
            {sortedProducts.length !== 1 ? "s" : ""}
          </span>
        </div>

        {/* COLLAPSIBLE EXTRA FILTERS (STATUS & STOCK) */}
        {showMoreFilters && (
          <div className="products-extra-filters">
            <select
              className="products-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Status</option>
              <option value="active">Published</option>
              <option value="scheduled">Scheduled</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>

            <select
              className="products-filter"
              value={stockFilter}
              onChange={(e) => {
                const val = e.target.value;
                setStockFilter(val);
                if (val === "all") {
                  setSearchParams({});
                } else {
                  setSearchParams({ stock: val });
                }
              }}
            >
              <option value="all">All Stock</option>
              <option value="low">Low Stock (≤ 15)</option>
              <option value="out">Out of Stock (0)</option>
              <option value="in">In Stock (&gt; 15)</option>
            </select>
          </div>
        )}

        {/* BULK ACTIONS BAR */}
        {canBulk && selectedIds.length > 0 && (
          <div className="products-bulk-bar">
            <span style={{ fontWeight: 600, fontSize: 13.5, color: "#1e3a8a" }}>
              {selectedIds.length} product(s) selected
            </span>
            <div className="products-bulk-controls">
              <select
                className="products-filter"
                style={{ height: 36 }}
                value={bulkAction}
                onChange={(e) => setBulkAction(e.target.value)}
                disabled={bulkBusy}
              >
                <option value="">Bulk Actions...</option>
                <option value="activate">Set Active</option>
                <option value="draft">Set Draft / Inactive</option>
                <option value="stock">Update Stock</option>
                <option value="category">Assign Category</option>
                {canDelete && <option value="delete">Delete Selected</option>}
              </select>

              {bulkAction === "stock" && (
                <input
                  type="number"
                  min="0"
                  className="products-bulk-input"
                  placeholder="New stock"
                  value={bulkStockValue}
                  onChange={(e) => setBulkStockValue(e.target.value)}
                  disabled={bulkBusy}
                />
              )}

              {bulkAction === "category" && (
                <select
                  className="products-filter"
                  style={{ height: 36 }}
                  value={bulkCategoryValue}
                  onChange={(e) => setBulkCategoryValue(e.target.value)}
                  disabled={bulkBusy}
                >
                  <option value="">Choose category...</option>
                  {categoryOptions.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                className="products-bulk-apply-btn"
                disabled={!bulkAction || bulkBusy}
                onClick={handleBulkApply}
              >
                {bulkBusy ? "Applying..." : "Apply"}
              </button>
              <button
                type="button"
                className="clear-product-filters"
                style={{ height: 36 }}
                disabled={bulkBusy}
                onClick={() => setSelectedIds([])}
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="products-loading">Loading products...</div>
        ) : (
          <div className="products-table-container">
            <table className="products-table">
              <thead>
                <tr>
                  <th style={{ width: 38 }}>
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all products on page"
                    />
                  </th>
                  <th>Image</th>
                  <th>Product</th>
                  <th>Category</th>
                  <th>
                    <button
                      type="button"
                      className="products-sort-btn"
                      onClick={() => handleSort("price")}
                    >
                      Price {renderSortIcon("price")}
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className="products-sort-btn"
                      onClick={() => handleSort("stock")}
                    >
                      Stock {renderSortIcon("stock")}
                    </button>
                  </th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {paginatedProducts.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="empty-products">
                      {search ||
                      categoryFilter !== "all" ||
                      subcategoryFilter !== "all" ||
                      stockFilter !== "all" ||
                      statusFilter !== "all"
                        ? "No products match your filters"
                        : "No products found"}
                    </td>
                  </tr>
                ) : (
                  paginatedProducts.map((product) => {
                    const hasCategory =
                      (Array.isArray(product.categories) &&
                        product.categories.length > 0) ||
                      Boolean(product.category?.name);
                    const stockNum = Number(product.stock ?? 0);
                    const stockClass =
                      stockNum === 0
                        ? "stock-out"
                        : stockNum <= 15
                        ? "stock-low"
                        : "stock-available";

                    return (
                      <tr
                        key={product._id}
                        className="clickable-row"
                        onClick={() => handleViewProduct(product)}
                      >
                        <td onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(product._id)}
                            onChange={() => toggleSelectOne(product._id)}
                            aria-label={`Select ${product.name}`}
                          />
                        </td>

                        <td>
                          {product.images?.length > 0 ? (
                            <img
                              className="product-image"
                              src={getProductImageUrl(product.images[0])}
                              alt={product.name}
                            />
                          ) : (
                            <div className="no-image">No Image</div>
                          )}
                        </td>

                        <td>
                          <div className="product-name-cell">
                            <strong title={product.name}>{product.name}</strong>
                            <span>{product.brand || "Decathlon"}</span>
                          </div>
                        </td>

                        <td
                          onClick={(e) => !hasCategory && e.stopPropagation()}
                        >
                          <div>
                            {Array.isArray(product.categories) &&
                            product.categories.length > 0
                              ? product.categories
                                  .map((c) => c.name || c)
                                  .join(", ")
                              : product.category?.name || (
                                  <select
                                    className="quick-category-select"
                                    defaultValue=""
                                    onChange={(e) =>
                                      handleQuickAssignCategory(
                                        product._id,
                                        e.target.value
                                      )
                                    }
                                    aria-label={`Assign category to ${product.name}`}
                                  >
                                    <option value="">+ Assign Category</option>
                                    {categoryOptions.map((cat) => (
                                      <option key={cat.id} value={cat.id}>
                                        {cat.name}
                                      </option>
                                    ))}
                                  </select>
                                )}
                          </div>
                          {product.subcategory && (
                            <small
                              style={{
                                color: "#777",
                                display: "block",
                                fontSize: "11px",
                                marginTop: "2px",
                              }}
                            >
                              {product.subcategory}
                            </small>
                          )}
                        </td>

                        <td>
                          <div className="price-cell">
                            {product.discountPrice > 0 ? (
                              <>
                                <strong>₹{product.discountPrice}</strong>
                                <span>₹{product.price}</span>
                              </>
                            ) : (
                              <strong>₹{product.price}</strong>
                            )}
                          </div>
                        </td>

                        <td>
                          <span className={stockClass}>{stockNum}</span>
                        </td>

                        <td>
                          {(() => {
                            const pStatus =
                              product.status || (product.isActive ? "active" : "draft");
                            if (pStatus === "scheduled") {
                              return (
                                <div className="product-status-stack">
                                  <span className="status-scheduled">Scheduled</span>
                                  {product.publishAt && (
                                    <span className="status-schedule-time">
                                      {new Date(product.publishAt).toLocaleString("en-IN", {
                                        day: "2-digit",
                                        month: "short",
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      })}
                                    </span>
                                  )}
                                </div>
                              );
                            }
                            if (pStatus === "archived") {
                              return <span className="status-archived">Archived</span>;
                            }
                            if (pStatus === "active" && product.isActive !== false) {
                              return (
                                <div className="product-status-stack">
                                  <span className="status-active">Published</span>
                                  {product.unpublishAt && (
                                    <span className="status-schedule-time">
                                      Ends{" "}
                                      {new Date(product.unpublishAt).toLocaleString("en-IN", {
                                        day: "2-digit",
                                        month: "short",
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      })}
                                    </span>
                                  )}
                                </div>
                              );
                            }
                            return <span className="status-inactive">Draft</span>;
                          })()}
                        </td>

                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="product-actions">
                            <button
                              type="button"
                              className="view-product-btn"
                              title="View Product"
                              aria-label="View Product"
                              disabled={!product?._id && !product?.id}
                              onClick={() => handleViewProduct(product)}
                            >
                              <MdVisibility />
                            </button>

                            {canEdit && (
                              <button
                                type="button"
                                className="edit-btn"
                                title="Edit Product"
                                onClick={() =>
                                  navigate(`/products/edit/${product._id}`)
                                }
                              >
                                <MdEdit />
                              </button>
                            )}

                            {canDelete && (
                              <button
                                type="button"
                                className="delete-btn"
                                title="Delete Product"
                                onClick={() =>
                                  openDeleteModal(product._id, product.name)
                                }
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

            {sortedProducts.length > 0 && (
              <div className="products-pagination-wrap">
                <span className="products-pagination-summary">
                  Showing{" "}
                  <strong>
                    {(currentPage - 1) * PRODUCTS_PER_PAGE + 1}
                  </strong>
                  –
                  <strong>
                    {Math.min(
                      currentPage * PRODUCTS_PER_PAGE,
                      sortedProducts.length
                    )}
                  </strong>{" "}
                  of <strong>{sortedProducts.length}</strong> products
                </span>

                {totalPages > 1 && (
                  <div
                    className="products-pagination"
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
        )}
      </div>

      {deleteModal.open && (
        <div className="delete-modal-overlay" onClick={closeDeleteModal}>
          <div className="delete-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="delete-modal-close"
              onClick={closeDeleteModal}
            >
              <MdClose />
            </button>

            <div className="delete-modal-icon">
              <MdDelete />
            </div>

            <h2>
              Delete{" "}
              {deleteModal.type === "bulk" ? "Selected Products" : "Product"}?
            </h2>

            <p>
              Are you sure you want to delete
              <strong> {deleteModal.name}</strong>?
            </p>

            <span className="delete-modal-warning">
              This action cannot be undone.
            </span>

            <div className="delete-modal-actions">
              <button
                type="button"
                className="modal-cancel-btn"
                disabled={bulkBusy}
                onClick={closeDeleteModal}
              >
                Cancel
              </button>

              <button
                type="button"
                className="modal-delete-btn"
                disabled={bulkBusy}
                onClick={handleDelete}
              >
                {bulkBusy
                  ? "Deleting..."
                  : deleteModal.type === "bulk"
                  ? "Delete Selected"
                  : "Delete Product"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Products;
