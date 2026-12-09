import axios from "axios";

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

/*
========================================
AUTH TOKEN & FORM DATA INTERCEPTOR
========================================
*/

api.interceptors.request.use(
  (config) => {
    if (!config._retryAttempted) {
      config.baseURL = API_URLS[activeUrlIndex];
    }
    const token = localStorage.getItem("adminToken");

    /*
    Do NOT send token on login
    */
    if (token && !config.url?.includes("/auth/login")) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    /*
    Allow browser to set multipart/form-data boundary automatically
    */
    if (config.data instanceof FormData) {
      delete config.headers["Content-Type"];
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config;
    const status = error.response?.status;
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

    const reqUrl = config?.url || "";
    if (
      status === 401 &&
      !reqUrl.includes("/auth/login") &&
      !reqUrl.includes("/auth/2fa/verify-login")
    ) {
      localStorage.removeItem("adminToken");
      localStorage.removeItem("adminUser");
      if (typeof window !== "undefined" && window.location.pathname !== "/") {
        window.location.href = "/";
      }
    }
    return Promise.reject(error);
  },
);

export default api;
