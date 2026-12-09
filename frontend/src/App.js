import React, { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { GoogleOAuthProvider } from "@react-oauth/google";

import "./App.css";

import Home from "./pages/Home";
import UserLogin from "./pages/UserLogin";
import UserRegister from "./pages/UserRegister";
import UserVerifyOTP from "./pages/UserVerifyOTP";
import GoogleConfirmation from "./pages/GoogleConfirmation";
import Cart from "./pages/Cart";
import Delivery from "./pages/Delivery";
import Payment from "./pages/Payment";
import OrderSuccess from "./pages/OrderSuccess";
import Profile from "./pages/Profile";
import MyAccount from "./pages/MyAccount";
import OrderDetail from "./pages/OrderDetail";
import AccountOverview from "./pages/AccountOverview";
import ReferAndEarn from "./pages/ReferAndEarn";
import Wishlist from "./pages/Wishlist";
import GiftCards from "./pages/GiftCards";
import ProductDetail from "./pages/ProductDetail";
import SportsDirectory from "./pages/SportsDirectory";
import SportLanding from "./pages/SportLanding";
import SportsCommunity from "./pages/SportsCommunity";
import ChallengeDetail from "./pages/ChallengeDetail";
import InfoPage from "./pages/InfoPage";
import Support from "./pages/Support/Support";
import SupportCategory from "./pages/Support/SupportCategory";
import SupportTickets from "./pages/Support/SupportTickets";
import SupportTicketForm from "./pages/Support/SupportTicketForm";
import SupportTicketDetails from "./pages/Support/SupportTicketDetails";
import CategoryRoutes from "./routes/categoryRoutes";
import ScrollToTop from "./components/ScrollToTop";
import AiChatbot from "./components/chat/AiChatbot";
import {
  isTokenExpired,
  getTokenRemainingTime,
  handleAutoLogout,
} from "./api/axios";

const GOOGLE_CLIENT_ID =
  process.env.REACT_APP_GOOGLE_CLIENT_ID ||
  "902081087966-cvuu00ce433nf87gfrp17f9sbial3nfv.apps.googleusercontent.com";

const AccountRoute = () => {
  const location = useLocation();
  const tab = new URLSearchParams(location.search).get("tab");
  if (tab === "orders" || tab === "order-returns" || tab === "address") {
    return <MyAccount />;
  }
  return <AccountOverview />;
};

function App() {
  useEffect(() => {
    let logoutTimer = null;

    const checkAndScheduleLogout = () => {
      if (logoutTimer) {
        clearTimeout(logoutTimer);
        logoutTimer = null;
      }

      const token = localStorage.getItem("token");
      if (!token) return;

      if (isTokenExpired(token)) {
        handleAutoLogout("Session expired. Please login again.");
        return;
      }

      const remainingMs = getTokenRemainingTime(token);
      if (remainingMs <= 0) {
        handleAutoLogout("Session expired. Please login again.");
        return;
      }

      logoutTimer = setTimeout(() => {
        handleAutoLogout("Session expired. Please login again.");
      }, remainingMs);
    };

    checkAndScheduleLogout();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        checkAndScheduleLogout();
      }
    };

    const handleAuthEvent = () => {
      checkAndScheduleLogout();
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("authChanged", handleAuthEvent);
    window.addEventListener("storage", handleAuthEvent);

    return () => {
      if (logoutTimer) {
        clearTimeout(logoutTimer);
      }
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("authChanged", handleAuthEvent);
      window.removeEventListener("storage", handleAuthEvent);
    };
  }, []);

  return (
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <BrowserRouter>
        <ScrollToTop />
        <div className="App">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/home" element={<Home />} />

            {CategoryRoutes}

            <Route path="/sports" element={<SportsDirectory />} />
            <Route path="/sport/:slug" element={<SportLanding />} />
            <Route path="/community" element={<SportsCommunity />} />
            <Route path="/community/challenge/:id" element={<ChallengeDetail />} />

            <Route path="/product/:id" element={<ProductDetail />} />
            <Route path="/products/:id" element={<ProductDetail />} />

            <Route path="/login" element={<UserLogin />} />

            <Route path="/register" element={<UserRegister />} />

            <Route path="/verify-otp" element={<UserVerifyOTP />} />

            <Route path="/google-confirmation" element={<GoogleConfirmation />} />

            <Route path="/cart" element={<Cart />} />

            <Route path="/wishlist" element={<Wishlist />} />

            <Route path="/gift-cards" element={<GiftCards />} />

            <Route path="/checkout/cart/delivery" element={<Delivery />} />

            <Route path="/payment" element={<Payment />} />
            <Route path="/payment/:orderId" element={<Payment />} />

            <Route path="/order-success/:orderId" element={<OrderSuccess />} />

            <Route path="/profile" element={<Profile />} />

            <Route path="/account" element={<AccountRoute />} />
            <Route path="/account/referrals" element={<ReferAndEarn />} />

            <Route path="/account/orders-returns" element={<MyAccount />} />
            <Route path="/account/orders/:orderId" element={<OrderDetail />} />
            <Route path="/account/orders-returns/:orderId" element={<OrderDetail />} />

            <Route path="/support" element={<Support />} />
            <Route path="/support/tickets" element={<SupportTickets />} />
            <Route path="/support/tickets/new" element={<SupportTicketForm />} />
            <Route path="/support/tickets/create" element={<SupportTicketForm />} />
            <Route path="/support/tickets/:ticketId" element={<SupportTicketDetails />} />
            <Route path="/support/category/:categoryId" element={<SupportCategory />} />
            <Route path="/support/:id" element={<SupportCategory />} />
            <Route path="/privacy" element={<InfoPage type="privacy" />} />
            <Route path="/terms" element={<InfoPage type="terms" />} />
            <Route path="/stores" element={<InfoPage type="stores" />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>

        <AiChatbot />

        <Toaster
          position="top-right"
          containerStyle={{
            zIndex: 9999999,
          }}
          toastOptions={{
            duration: 2000,
            style: {
              zIndex: 9999999,
            },
          }}
        />
      </BrowserRouter>
    </GoogleOAuthProvider>
  );
}

export default App;
