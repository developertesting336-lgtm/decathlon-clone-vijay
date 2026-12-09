import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import "./App.css";

import AdminLogin from "./pages/AdminLogin";
import AcceptInvite from "./pages/AcceptInvite";
import Dashboard from "./pages/Dashboard";
import Products from "./pages/Products";
import Users from "./pages/Users";

import AddProduct from "./components/product/AddProduct";
import EditProduct from "./components/product/EditProduct";
import ViewProduct from "./components/product/ViewProduct";
import KitBundles from "./pages/KitBundles";

import Categories from "./pages/Categories";
import Sports from "./pages/Sports";
import Challenges from "./pages/Challenges";
import AddCategory from "./components/category/AddCategory";
import EditCategory from "./components/category/EditCategory";

import Orders from "./pages/Orders";
import Coupons from "./pages/Coupons";
import GiftCards from "./pages/GiftCards";
import Offers from "./pages/Offers";
import Referrals from "./pages/Referrals";
import AddCoupon from "./components/coupon/AddCoupon";
import EditCoupon from "./components/coupon/EditCoupon";
import Banners from "./pages/Banners";
import AddBanner from "./components/banners/AddBanner";
import EditBanner from "./components/banners/EditBanner";

import AiKnowledgeManager from "./pages/AiKnowledgeManager";
import AdminProfile from "./pages/AdminProfile";
import NotificationInbox from "./pages/NotificationInbox";
import Reviews from "./pages/Reviews";
import ProductQuestions from "./pages/ProductQuestions";
import SizeGuides from "./pages/SizeGuides";
import StockAlerts from "./pages/StockAlerts";
import RolesPermissions from "./pages/RolesPermissions";
import AuditLogs from "./pages/AuditLogs";
import Sessions from "./pages/Sessions";
import SupportManagement from "./pages/Support/SupportManagement";
import AddSupportCategory from "./pages/Support/AddCategory";
import EditSupportCategory from "./pages/Support/EditCategory";
import AddFAQ from "./pages/Support/AddFAQ";
import EditFAQ from "./pages/Support/EditFAQ";
import AdminSupportTicketDetails from "./pages/Support/AdminSupportTicketDetails";

import AdminLayout from "./components/AdminLayout";
import AdminProtectedRoute from "./components/AdminProtectedRoute";

function App() {
  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        reverseOrder={false}
        containerStyle={{
          zIndex: 9999999,
        }}
        toastOptions={{
          duration: 3000,
          style: {
            zIndex: 9999999,
          },
        }}
      />

      <Routes>
        <Route path="/" element={<AdminLogin />} />
        <Route path="/accept-invite/:token" element={<AcceptInvite />} />

        <Route
          path="/dashboard"
          element={
            <AdminProtectedRoute module="dashboard" action="view">
              <AdminLayout>
                <Dashboard />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/products"
          element={
            <AdminProtectedRoute module="products" action="view">
              <AdminLayout>
                <Products />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/products/add"
          element={
            <AdminProtectedRoute module="products" action="create">
              <AdminLayout>
                <AddProduct />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/products/:id"
          element={
            <AdminProtectedRoute module="products" action="view">
              <AdminLayout>
                <ViewProduct />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/products/view/:id"
          element={
            <AdminProtectedRoute module="products" action="view">
              <AdminLayout>
                <ViewProduct />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/products/edit/:id"
          element={
            <AdminProtectedRoute module="products" action="edit">
              <AdminLayout>
                <EditProduct />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/kit-bundles"
          element={
            <AdminProtectedRoute module="products" action="view">
              <AdminLayout>
                <KitBundles />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/referrals"
          element={
            <AdminProtectedRoute module="users" action="view">
              <AdminLayout>
                <Referrals />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/categories"
          element={
            <AdminProtectedRoute module="categories" action="view">
              <AdminLayout>
                <Categories />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/categories/add"
          element={
            <AdminProtectedRoute module="categories" action="create">
              <AdminLayout>
                <AddCategory />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/categories/edit/:id"
          element={
            <AdminProtectedRoute module="categories" action="edit">
              <AdminLayout>
                <EditCategory />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/sports"
          element={
            <AdminProtectedRoute module="categories" action="view">
              <AdminLayout>
                <Sports />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/challenges"
          element={
            <AdminProtectedRoute module="categories" action="view">
              <AdminLayout>
                <Challenges />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/orders"
          element={
            <AdminProtectedRoute module="orders" action="view">
              <AdminLayout>
                <Orders />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/coupons"
          element={
            <AdminProtectedRoute module="coupons" action="view">
              <AdminLayout>
                <Coupons />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/gift-cards"
          element={
            <AdminProtectedRoute module="coupons" action="view">
              <AdminLayout>
                <GiftCards />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/coupons/add"
          element={
            <AdminProtectedRoute module="coupons" action="create">
              <AdminLayout>
                <AddCoupon />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/coupons/edit/:id"
          element={
            <AdminProtectedRoute module="coupons" action="edit">
              <AdminLayout>
                <EditCoupon />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/offers"
          element={
            <AdminProtectedRoute module="offers" action="view">
              <AdminLayout>
                <Offers />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/users"
          element={
            <AdminProtectedRoute module="users" action="view">
              <AdminLayout>
                <Users />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/roles"
          element={
            <AdminProtectedRoute module="users" action="manageRoles">
              <AdminLayout>
                <RolesPermissions />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/audit-logs"
          element={
            <AdminProtectedRoute module="auditLogs" action="view">
              <AdminLayout>
                <AuditLogs />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/sessions"
          element={
            <AdminProtectedRoute module="sessions" action="view">
              <AdminLayout>
                <Sessions />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/banners"
          element={
            <AdminProtectedRoute module="banners" action="view">
              <AdminLayout>
                <Banners />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/banners/add"
          element={
            <AdminProtectedRoute module="banners" action="create">
              <AdminLayout>
                <AddBanner />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/banners/edit/:id"
          element={
            <AdminProtectedRoute module="banners" action="edit">
              <AdminLayout>
                <EditBanner />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/ai-knowledge"
          element={
            <AdminProtectedRoute module="aiKnowledge" action="view">
              <AdminLayout>
                <AiKnowledgeManager />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/support-tickets"
          element={<Navigate to="/admin/support?tab=tickets" replace />}
        />

        <Route
          path="/profile"
          element={
            <AdminProtectedRoute>
              <AdminLayout>
                <AdminProfile />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/notifications"
          element={
            <AdminProtectedRoute module="notifications" action="view">
              <AdminLayout>
                <NotificationInbox />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        {/* SUPPORT & FAQ MANAGEMENT */}
        <Route
          path="/admin/support"
          element={
            <AdminProtectedRoute module="support" action="view">
              <AdminLayout>
                <SupportManagement />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/admin/support/categories/add"
          element={
            <AdminProtectedRoute module="support" action="manage">
              <AdminLayout>
                <AddSupportCategory />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/admin/support/categories/edit/:id"
          element={
            <AdminProtectedRoute module="support" action="manage">
              <AdminLayout>
                <EditSupportCategory />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/admin/support/faqs/add"
          element={
            <AdminProtectedRoute module="support" action="manage">
              <AdminLayout>
                <AddFAQ />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/admin/support/faqs/edit/:id"
          element={
            <AdminProtectedRoute module="support" action="manage">
              <AdminLayout>
                <EditFAQ />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/admin/support/tickets"
          element={<Navigate to="/admin/support?tab=tickets" replace />}
        />

        <Route
          path="/admin/support/tickets/:ticketId"
          element={
            <AdminProtectedRoute module="support" action="view">
              <AdminLayout>
                <AdminSupportTicketDetails />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        {/* Alias routes for /support */}
        <Route
          path="/support"
          element={
            <AdminProtectedRoute module="support" action="view">
              <AdminLayout>
                <SupportManagement />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/support/categories/add"
          element={
            <AdminProtectedRoute module="support" action="manage">
              <AdminLayout>
                <AddSupportCategory />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/support/categories/edit/:id"
          element={
            <AdminProtectedRoute module="support" action="manage">
              <AdminLayout>
                <EditSupportCategory />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/support/faqs/add"
          element={
            <AdminProtectedRoute module="support" action="manage">
              <AdminLayout>
                <AddFAQ />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/support/faqs/edit/:id"
          element={
            <AdminProtectedRoute module="support" action="manage">
              <AdminLayout>
                <EditFAQ />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/support/tickets"
          element={<Navigate to="/admin/support?tab=tickets" replace />}
        />

        <Route
          path="/support/tickets/:ticketId"
          element={
            <AdminProtectedRoute module="support" action="view">
              <AdminLayout>
                <AdminSupportTicketDetails />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />

        <Route
          path="/reviews"
          element={
            <AdminProtectedRoute module="reviews" action="view">
              <AdminLayout>
                <Reviews />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/product-questions"
          element={
            <AdminProtectedRoute module="reviews" action="view">
              <AdminLayout>
                <ProductQuestions />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/size-guides"
          element={
            <AdminProtectedRoute module="sizeGuides" action="view">
              <AdminLayout>
                <SizeGuides />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />
        <Route
          path="/stock-alerts"
          element={
            <AdminProtectedRoute module="stockAlerts" action="view">
              <AdminLayout>
                <StockAlerts />
              </AdminLayout>
            </AdminProtectedRoute>
          }
        />
        <Route path="/homepage-sections" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
