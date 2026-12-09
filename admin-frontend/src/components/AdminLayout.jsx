import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import {
  MdDashboard,
  MdInventory2,
  MdCategory,
  MdShoppingBag,
  MdPeople,
  MdImage,
  MdSmartToy,
  MdLogout,
  MdMenu,
  MdKeyboardDoubleArrowLeft,
  MdAccountCircle,
  MdStorefront,
  MdNotifications,
  MdLocalOffer,
  MdCardGiftcard,
  MdFlashOn,
  MdHelpCenter,
  MdRateReview,
  MdQuestionAnswer,
  MdStraighten,
  MdNotificationsActive,
  MdAdminPanelSettings,
  MdDevices,
  MdHistory,
  MdLayers,
  MdSportsSoccer,
  MdEmojiEvents,
} from "react-icons/md";

import api from "../api/axios";
import socket from "../socket/socket";
import { hasPermission, ROLE_LABELS } from "../utils/rbac";
import "../styles/AdminLayout.css";
import DecathlonLogo from "./DecathlonLogo";
import AdminNotificationBell from "./AdminNotificationBell";

const AdminLayout = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(
    () => typeof window !== "undefined" && window.innerWidth > 700
  );

  const navigate = useNavigate();
  const location = useLocation();

  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [sidebarTooltip, setSidebarTooltip] = useState(null);

  const [adminUser, setAdminUser] = useState(() => {
    try {
      return (
        JSON.parse(localStorage.getItem("adminUser")) || {
          name: "Vijay",
          role: "admin",
          avatar: "",
        }
      );
    } catch {
      return { name: "Vijay", role: "admin", avatar: "" };
    }
  });

  useEffect(() => {
    const handleUserUpdate = () => {
      try {
        const u = JSON.parse(localStorage.getItem("adminUser"));
        if (u) setAdminUser(u);
      } catch (e) {}
    };
    window.addEventListener("adminUserUpdated", handleUserUpdate);
    return () => window.removeEventListener("adminUserUpdated", handleUserUpdate);
  }, []);

  const handleNav = (path) => {
    navigate(path);
    if (typeof window !== "undefined" && window.innerWidth <= 700) {
      setSidebarOpen(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("adminToken");
    localStorage.removeItem("adminUser");
    if (typeof window !== "undefined" && window.innerWidth <= 700) {
      setSidebarOpen(false);
    }
    toast.success("Logged out successfully");
    navigate("/");
  };


  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth <= 700) {
      setSidebarOpen(false);
    }
  }, [location.pathname]);

  // Fetch unread notification count and listen for updates
  useEffect(() => {
    const fetchUnread = async () => {
      try {
        const token = localStorage.getItem("adminToken");
        if (!token) return;
        const res = await api.get("/notifications?read=false&limit=1");
        setUnreadNotifications(Number(res.data?.unreadCount || 0));
      } catch (e) {}
    };
    fetchUnread();

    const handleUnreadSync = (e) => {
      if (typeof e.detail === "number") {
        setUnreadNotifications(e.detail);
      }
    };
    window.addEventListener("adminUnreadCountUpdated", handleUnreadSync);

    const handleSocketNotif = (notif) => {
      if (notif && notif.isTest) return;
      setUnreadNotifications((prev) => prev + 1);
    };
    socket.on("admin_notification", handleSocketNotif);

    return () => {
      window.removeEventListener("adminUnreadCountUpdated", handleUnreadSync);
      socket.off("admin_notification", handleSocketNotif);
    };
  }, []);

  const isActive = (path) => location.pathname === path;
  const isNotificationsActive = location.pathname.startsWith("/notifications");
  const isProductsActive = location.pathname.startsWith("/products");
  const isKitBundlesActive = location.pathname.startsWith("/kit-bundles");
  const isCategoriesActive = location.pathname.startsWith("/categories");
  const isSportsActive = location.pathname.startsWith("/sports");
  const isChallengesActive = location.pathname.startsWith("/challenges");
  const isReviewsActive = location.pathname.startsWith("/reviews");
  const isProductQuestionsActive = location.pathname.startsWith("/product-questions");
  const isSizeGuidesActive = location.pathname.startsWith("/size-guides");
  const isStockAlertsActive = location.pathname.startsWith("/stock-alerts");
  const isOrdersActive = location.pathname.startsWith("/orders");
  const isCouponsActive = location.pathname.startsWith("/coupons");
  const isGiftCardsActive = location.pathname.startsWith("/gift-cards");
  const isOffersActive = location.pathname.startsWith("/offers");
  const isReferralsActive = location.pathname.startsWith("/referrals");
  const isUsersActive = location.pathname.startsWith("/users");
  const isRolesActive = location.pathname.startsWith("/roles");
  const isAuditActive = location.pathname.startsWith("/audit-logs");
  const isSessionsActive = location.pathname.startsWith("/sessions");
  const isBannersActive = location.pathname.startsWith("/banners");
  const isAiActive = location.pathname.startsWith("/ai-knowledge");
  const isSupportActive =
    location.pathname.startsWith("/admin/support") ||
    location.pathname.startsWith("/support");
  const isProfileActive = location.pathname.startsWith("/profile");

  const canDashboard = hasPermission(adminUser, "dashboard", "view");
  const canNotifications = hasPermission(adminUser, "notifications", "view");
  const canProducts = hasPermission(adminUser, "products", "view");
  const canCategories = hasPermission(adminUser, "categories", "view");
  const canSizeGuides = hasPermission(adminUser, "sizeGuides", "view");
  const canReviews = hasPermission(adminUser, "reviews", "view");
  const canStockAlerts = hasPermission(adminUser, "stockAlerts", "view");
  const canOrders = hasPermission(adminUser, "orders", "view");
  const canCoupons = hasPermission(adminUser, "coupons", "view");
  const canOffers = hasPermission(adminUser, "offers", "view");
  const canBanners = hasPermission(adminUser, "banners", "view");
  const canAi = hasPermission(adminUser, "aiKnowledge", "view");
  const canSupport = hasPermission(adminUser, "support", "view");
  const canUsers = hasPermission(adminUser, "users", "view");
  const canManageRoles = hasPermission(adminUser, "users", "manageRoles");
  const canAuditLogs = hasPermission(adminUser, "auditLogs", "view");
  const canSessions = hasPermission(adminUser, "sessions", "view");

  const hasCatalogSection =
    canProducts || canCategories || canSizeGuides || canReviews || canStockAlerts;
  const hasCommerceSection = canOrders || canCoupons || canOffers || canBanners;
  const hasIntelligenceSection = canAi || canSupport;

  useEffect(() => {
    if (sidebarOpen) {
      setSidebarTooltip(null);
    }
  }, [sidebarOpen]);

  const handleSidebarMouseOver = (e) => {
    if (sidebarOpen) return;
    const btn = e.target.closest("button[title]");
    if (!btn) {
      setSidebarTooltip(null);
      return;
    }
    const text = btn.getAttribute("title");
    if (!text) return;
    const rect = btn.getBoundingClientRect();
    setSidebarTooltip({
      text,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  };

  return (
    <div
      className={`admin-layout ${
        sidebarOpen ? "sidebar-open" : "sidebar-closed"
      }`}
    >
      {/* MOBILE SCREEN BACKDROP OVERLAY */}
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className="admin-sidebar"
        onMouseOver={handleSidebarMouseOver}
        onMouseLeave={() => setSidebarTooltip(null)}
      >
        <div className="sidebar-header">
          {sidebarOpen ? (
            <>
              <div className="sidebar-brand" onClick={() => handleNav("/dashboard")}>
                <DecathlonLogo height={18} />
                <span className="brand-badge">ENTERPRISE</span>
              </div>
              <button
                type="button"
                className="sidebar-toggle"
                onClick={() => setSidebarOpen(false)}
                title="Collapse Sidebar"
              >
                <MdKeyboardDoubleArrowLeft />
              </button>
            </>
          ) : (
            <div className="sidebar-collapsed-header">
              <button
                type="button"
                className="sidebar-brand-collapsed"
                onClick={() => handleNav("/dashboard")}
                title="Decathlon Admin Dashboard"
              >
                <span className="brand-logo-icon">D</span>
              </button>
              <button
                type="button"
                className="sidebar-toggle"
                onClick={() => setSidebarOpen(true)}
                title="Expand Sidebar"
              >
                <MdMenu />
              </button>
            </div>
          )}
        </div>

        <nav className="sidebar-menu">
          {/* SECTION: OVERVIEW */}
          {sidebarOpen && (canDashboard || canNotifications) && (
            <span className="nav-group-title">OVERVIEW</span>
          )}

          {canDashboard && (
            <button
              type="button"
              className={isActive("/dashboard") ? "active" : ""}
              onClick={() => handleNav("/dashboard")}
              title="Dashboard Overview"
            >
              <MdDashboard />
              {sidebarOpen && <span>Dashboard</span>}
            </button>
          )}

          {canNotifications && (
            <button
              type="button"
              className={isNotificationsActive ? "active" : ""}
              onClick={() => handleNav("/notifications")}
              title="Notification Inbox"
            >
              <div className="sidebar-icon-wrap">
                <MdNotifications />
                {unreadNotifications > 0 && <span className="sidebar-dot-badge" />}
              </div>
              {sidebarOpen && (
                <span className="sidebar-label-with-pill">
                  <span>Notifications</span>
                  {unreadNotifications > 0 && (
                    <span className="sidebar-unread-pill">{unreadNotifications}</span>
                  )}
                </span>
              )}
            </button>
          )}

          {/* SECTION: CATALOG */}
          {sidebarOpen && hasCatalogSection && (
            <span className="nav-group-title">CATALOG</span>
          )}

          {canProducts && (
            <button
              type="button"
              className={isProductsActive ? "active" : ""}
              onClick={() => handleNav("/products")}
              title="Manage Products"
            >
              <MdInventory2 />
              {sidebarOpen && <span>Products</span>}
            </button>
          )}

          {canProducts && (
            <button
              type="button"
              className={isKitBundlesActive ? "active" : ""}
              onClick={() => handleNav("/kit-bundles")}
              title="Complete the Kit Bundles"
            >
              <MdLayers />
              {sidebarOpen && <span>Kit Bundles</span>}
            </button>
          )}

          {canCategories && (
            <button
              type="button"
              className={isCategoriesActive ? "active" : ""}
              onClick={() => handleNav("/categories")}
              title="Manage Categories"
            >
              <MdCategory />
              {sidebarOpen && <span>Categories</span>}
            </button>
          )}

          {canCategories && (
            <button
              type="button"
              className={isSportsActive ? "active" : ""}
              onClick={() => handleNav("/sports")}
              title="Shop by Sport"
            >
              <MdSportsSoccer />
              {sidebarOpen && <span>Shop by Sport</span>}
            </button>
          )}

          {canCategories && (
            <button
              type="button"
              className={isChallengesActive ? "active" : ""}
              onClick={() => handleNav("/challenges")}
              title="Sports Challenges"
            >
              <MdEmojiEvents />
              {sidebarOpen && <span>Challenges</span>}
            </button>
          )}

          {canSizeGuides && (
            <button
              type="button"
              className={isSizeGuidesActive ? "active" : ""}
              onClick={() => handleNav("/size-guides")}
              title="Manage Size Guides"
            >
              <MdStraighten />
              {sidebarOpen && <span>Size Guides</span>}
            </button>
          )}

          {canReviews && (
            <button
              type="button"
              className={isReviewsActive ? "active" : ""}
              onClick={() => handleNav("/reviews")}
              title="Customer Product Reviews"
            >
              <MdRateReview />
              {sidebarOpen && <span>Reviews</span>}
            </button>
          )}

          {canReviews && (
            <button
              type="button"
              className={isProductQuestionsActive ? "active" : ""}
              onClick={() => handleNav("/product-questions")}
              title="Product Q&A Management"
            >
              <MdQuestionAnswer />
              {sidebarOpen && <span>Product Q&amp;A</span>}
            </button>
          )}

          {canStockAlerts && (
            <button
              type="button"
              className={isStockAlertsActive ? "active" : ""}
              onClick={() => handleNav("/stock-alerts")}
              title="Restock Alert Subscribers"
            >
              <MdNotificationsActive />
              {sidebarOpen && <span>Stock Alerts</span>}
            </button>
          )}

          {/* SECTION: COMMERCE & SALES */}
          {sidebarOpen && hasCommerceSection && (
            <span className="nav-group-title">COMMERCE</span>
          )}

          {canOrders && (
            <button
              type="button"
              className={isOrdersActive ? "active" : ""}
              onClick={() => handleNav("/orders")}
              title="Customer Orders"
            >
              <MdShoppingBag />
              {sidebarOpen && <span>Orders</span>}
            </button>
          )}

          {canCoupons && (
            <button
              type="button"
              className={isCouponsActive ? "active" : ""}
              onClick={() => handleNav("/coupons")}
              title="Discount Coupons"
            >
              <MdLocalOffer />
              {sidebarOpen && <span>Coupons</span>}
            </button>
          )}

          {canCoupons && (
            <button
              type="button"
              className={isGiftCardsActive ? "active" : ""}
              onClick={() => handleNav("/gift-cards")}
              title="Digital Gift Cards"
            >
              <MdCardGiftcard />
              {sidebarOpen && <span>Gift Cards</span>}
            </button>
          )}

          {canOffers && (
            <button
              type="button"
              className={isOffersActive ? "active" : ""}
              onClick={() => handleNav("/offers")}
              title="Promotional Offers & Deals"
            >
              <MdFlashOn />
              {sidebarOpen && <span>Offers</span>}
            </button>
          )}

          {hasPermission(adminUser, "users", "view") && (
            <button
              type="button"
              className={isReferralsActive ? "active" : ""}
              onClick={() => handleNav("/referrals")}
              title="Referral Program"
            >
              <MdCardGiftcard />
              {sidebarOpen && <span>Referrals</span>}
            </button>
          )}

          {canBanners && (
            <button
              type="button"
              className={isBannersActive ? "active" : ""}
              onClick={() => handleNav("/banners")}
              title="Hero & Category Banners"
            >
              <MdImage />
              {sidebarOpen && <span>Banners</span>}
            </button>
          )}

          {/* SECTION: INTELLIGENCE */}
          {sidebarOpen && hasIntelligenceSection && (
            <span className="nav-group-title">INTELLIGENCE</span>
          )}

          {canAi && (
            <button
              type="button"
              className={isAiActive ? "active" : ""}
              onClick={() => handleNav("/ai-knowledge")}
              title="Gemini AI Shopping Knowledge"
            >
              <MdSmartToy />
              {sidebarOpen && <span>AI Knowledge</span>}
            </button>
          )}

          {canSupport && (
            <button
              type="button"
              className={isSupportActive ? "active" : ""}
              onClick={() => handleNav("/admin/support")}
              title="Help Center Categories, FAQs & Tickets"
            >
              <MdHelpCenter />
              {sidebarOpen && <span>Support</span>}
            </button>
          )}

          {/* SECTION: SETTINGS */}
          {sidebarOpen && <span className="nav-group-title">ADMINISTRATION</span>}

          {canUsers && (
            <button
              type="button"
              className={isUsersActive ? "active" : ""}
              onClick={() => handleNav("/users")}
              title="Customer Directory"
            >
              <MdPeople />
              {sidebarOpen && <span>Users</span>}
            </button>
          )}

          {canManageRoles && (
            <button
              type="button"
              className={isRolesActive ? "active" : ""}
              onClick={() => handleNav("/roles")}
              title="Staff Roles & Granular Permissions"
            >
              <MdAdminPanelSettings />
              {sidebarOpen && <span>Roles & Permissions</span>}
            </button>
          )}

          {canAuditLogs && (
            <button
              type="button"
              className={isAuditActive ? "active" : ""}
              onClick={() => handleNav("/audit-logs")}
              title="Audit Logs & IP Tracking"
            >
              <MdHistory />
              {sidebarOpen && <span>Audit Logs</span>}
            </button>
          )}

          {canSessions && (
            <button
              type="button"
              className={isSessionsActive ? "active" : ""}
              onClick={() => handleNav("/sessions")}
              title="Active Sessions & Forced Logout"
            >
              <MdDevices />
              {sidebarOpen && <span>Sessions</span>}
            </button>
          )}

          <button
            type="button"
            className={isProfileActive ? "active" : ""}
            onClick={() => handleNav("/profile")}
            title="Admin Profile & Security"
          >
            <MdAccountCircle />
            {sidebarOpen && <span>Admin Profile</span>}
          </button>
        </nav>

        {/* LOGOUT */}
        <button type="button" className="sidebar-logout" onClick={handleLogout}>
          <MdLogout />
          {sidebarOpen && <span>Logout</span>}
        </button>
      </aside>

      {!sidebarOpen && sidebarTooltip && (
        <div
          className="sidebar-floating-tooltip"
          style={{ top: sidebarTooltip.top, left: sidebarTooltip.left }}
          role="tooltip"
        >
          {sidebarTooltip.text}
        </div>
      )}

      <main className="admin-content">
        <header className="admin-topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="topbar-menu-btn"
              onClick={() => setSidebarOpen((prev) => !prev)}
              title="Toggle Navigation Menu"
              aria-label="Toggle Navigation Menu"
            >
              <MdMenu />
            </button>
            <div
              className="topbar-brand-mobile"
              onClick={() => handleNav("/dashboard")}
              title="Decathlon Admin Dashboard"
            >
              <DecathlonLogo height={16} />
              <span className="brand-badge">ADMIN</span>
            </div>
          </div>

          <div className="topbar-right">
            <a
              href={
                typeof window !== "undefined" &&
                (window.location.hostname === "localhost" ||
                  window.location.hostname === "127.0.0.1" ||
                  window.location.hostname.startsWith("192.168."))
                  ? "http://localhost:3000"
                  : "https://decathlon-clone-store.vercel.app"
              }
              target="_blank"
              rel="noopener noreferrer"
              className="topbar-storefront-btn"
              title="Open Decathlon Customer Storefront"
            >
              <MdStorefront />
              <span className="storefront-btn-text">Storefront</span>
            </a>

            <AdminNotificationBell />

            <div
              className="admin-user"
              onClick={() => handleNav("/profile")}
              title="Manage Admin Profile & Settings"
            >
              <div className="admin-avatar">
                {adminUser?.avatar ? (
                  <img
                    src={adminUser.avatar}
                    alt={adminUser.name || "Admin"}
                    className="topbar-avatar-img"
                    onError={(e) => {
                      e.target.style.display = "none";
                    }}
                  />
                ) : (
                  adminUser?.name?.charAt(0)?.toUpperCase() || "V"
                )}
              </div>

              <div className="admin-user-info">
                <strong className="admin-user-name">{adminUser?.name || "Vijay"}</strong>
                <span className="admin-user-role">
                  {ROLE_LABELS[adminUser?.role] || adminUser?.role || "Admin"} • Profile
                </span>
              </div>
            </div>
          </div>
        </header>

        <section className="admin-page-content">{children}</section>
      </main>
    </div>
  );
};

export default AdminLayout;
