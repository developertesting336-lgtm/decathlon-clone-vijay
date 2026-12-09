import { toggleGuestWishlist, getGuestWishlistIds } from "../utils/guestWishlist";
import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import toast from "react-hot-toast";

let lastToastTime = 0;

export const isTokenExpired = (token) => {
  if (!token || typeof token !== "string") {
    return true;
  }
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return true;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    const decoded = JSON.parse(jsonPayload);
    if (!decoded.exp) return false;
    return decoded.exp * 1000 <= Date.now() + 2000;
  } catch {
    return true;
  }
};

export const getTokenRemainingTime = (token) => {
  if (!token || typeof token !== "string") return 0;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return 0;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    const decoded = JSON.parse(jsonPayload);
    if (!decoded.exp) return 0;
    return Math.max(0, decoded.exp * 1000 - Date.now());
  } catch {
    return 0;
  }
};

export const handleAutoLogout = (
  reason = "Session expired. Please login again."
) => {
  const hadAuth = Boolean(
    localStorage.getItem("token") || localStorage.getItem("user")
  );

  localStorage.removeItem("token");
  localStorage.removeItem("user");

  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("authChanged"));
    window.dispatchEvent(new Event("cartUpdated"));

    if (hadAuth) {
      const now = Date.now();
      if (now - lastToastTime > 3000) {
        lastToastTime = now;
        toast.error(reason);
      }

      const protectedPaths = [
        "/account",
        "/profile",
        "/checkout",
        "/delivery",
        "/payment",
      ];
      const isProtected = protectedPaths.some((path) =>
        window.location.pathname.startsWith(path)
      );

      if (isProtected) {
        window.location.href = "/login";
      }
    }
  }
};

const isLocalhost = () =>
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname.startsWith("192.168."));

const getApiUrls = () => {
  if (isLocalhost()) {
    return [`http://${window.location.hostname}:5000/api`];
  }

  const candidates = [
    process.env.REACT_APP_API_URL,
    process.env.REACT_APP_FALLBACK_API_URL,
    "https://decathlon-clone-backend.onrender.com/api",
    "https://decathlon-clone-backend.vercel.app/api",
  ]
    .filter((url) => url && !url.includes("decathlon-clone-pi"))
    .map((url) => url.replace(/\/+$/, ""));

  return [...new Set(candidates)];
};

const API_URLS = getApiUrls();
let activeUrlIndex = 0;

export const getBackendBaseUrl = () => {
  const currentApiUrl = api.defaults.baseURL || API_URLS[activeUrlIndex] || API_URLS[0];
  return currentApiUrl.replace(/\/api\/?$/, "");
};

const api = axios.create({
  baseURL: API_URLS[0],
});

api.interceptors.request.use(
  (config) => {
    if (!config._retryAttempted) {
      config.baseURL = API_URLS[activeUrlIndex];
    }
    const token = localStorage.getItem("token");

    if (token) {
      if (isTokenExpired(token)) {
        handleAutoLogout("Session expired. Please login again.");
        delete config.headers.Authorization;
      } else {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }

    if (config.data instanceof FormData) {
      delete config.headers["Content-Type"];
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error) => {
    const config = error?.config;
    const status = error?.response?.status;
    const isFailoverEligible = !error?.response || status >= 500;

    if (config && isFailoverEligible && API_URLS.length > 1) {
      const triedUrls = config._triedUrls || [config.baseURL || API_URLS[activeUrlIndex]];
      const nextUrl = API_URLS.find((url) => !triedUrls.includes(url));

      if (nextUrl) {
        activeUrlIndex = API_URLS.indexOf(nextUrl);
        api.defaults.baseURL = nextUrl;
        config._triedUrls = [...triedUrls, nextUrl];
        config._retryAttempted = true;
        config.baseURL = nextUrl;
        return api.request(config);
      }
    }

    if (status === 401) {
      const token = localStorage.getItem("token");
      if (token) {
        handleAutoLogout(
          error?.response?.data?.message || "Session expired. Please login again."
        );
      }
    }
    return Promise.reject(error);
  }
);

export const toggleWishlist = async (productId, product = null) => {
  const token = localStorage.getItem("token");
  if (!token) {
    const res = toggleGuestWishlist(product || productId);
    toast.success(res.message);
    return res.added;
  }

  try {
    const response = await api.post(
      "/wishlist",
      { productId },
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );
    toast.success(response.data?.message || "Added to wishlist â¤ï¸");
    return true;
  } catch (error) {
    if (error.response?.data?.message === "Product already in wishlist") {
      try {
        await api.delete(`/wishlist/${productId}`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        toast.success("Removed from wishlist");
        return false;
      } catch (delErr) {
        toast("Product is already in your wishlist");
        return true;
      }
    }
    toast.error(error.response?.data?.message || "Failed to update wishlist");
    return false;
  }
};

export const useWishlist = () => {
  const [wishlistIds, setWishlistIds] = useState([]);

  const fetchWishlist = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      setWishlistIds(getGuestWishlistIds());
      return;
    }
    try {
      const response = await api.get("/wishlist", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const products = response.data?.wishlist?.products || [];
      const ids = products.map((p) => (typeof p === "string" ? p : p._id));
      setWishlistIds(ids);
    } catch (e) {
      console.error("useWishlist fetch error", e);
    }
  }, []);

  useEffect(() => {
    fetchWishlist();

    const handleWishlistUpdated = () => {
      fetchWishlist();
    };

    window.addEventListener("wishlistUpdated", handleWishlistUpdated);

    return () => {
      window.removeEventListener("wishlistUpdated", handleWishlistUpdated);
    };
  }, [fetchWishlist]);

  const handleToggle = async (productId, product = null) => {
    await toggleWishlist(productId, product);
    window.dispatchEvent(new Event("wishlistUpdated"));
    fetchWishlist();
  };

  const isWishlisted = (productId) => {
    return wishlistIds.some((id) => String(id) === String(productId));
  };

  return { wishlistIds, isWishlisted, handleToggle };
};

export default api;

