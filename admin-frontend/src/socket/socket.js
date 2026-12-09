import { io } from "socket.io-client";

const isLocalhost =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname.startsWith("192.168."));

const getSocketURLs = () => {
  if (isLocalhost) {
    return [`http://${window.location.hostname}:5000`];
  }

  const candidates = [
    process.env.REACT_APP_SOCKET_URL,
    process.env.REACT_APP_API_URL?.replace(/\/api\/?$/, ""),
    process.env.REACT_APP_SOCKET_FALLBACK_URL,
    process.env.REACT_APP_FALLBACK_API_URL?.replace(/\/api\/?$/, ""),
    "https://decathlon-clone-backend.onrender.com",
    "https://decathlon-clone-backend.vercel.app",
  ]
    .filter((url) => url && !url.includes("decathlon-clone-pi"))
    .map((url) => url.replace(/\/+$/, ""));

  return [...new Set(candidates)];
};

const SOCKET_URLS = getSocketURLs();
let activeSocketIndex = 0;
let connectErrorCount = 0;

// Render.com supports WebSockets natively — use websocket first, polling as fallback.
const socket = io(SOCKET_URLS[0], {
  transports: ["websocket", "polling"],
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: 15,
  reconnectionDelay: 2000,
  timeout: 20000,
});

socket.on("connect_error", () => {
  connectErrorCount += 1;
  if (SOCKET_URLS.length > 1 && connectErrorCount >= 3) {
    connectErrorCount = 0;
    activeSocketIndex = (activeSocketIndex + 1) % SOCKET_URLS.length;
    socket.io.uri = SOCKET_URLS[activeSocketIndex];
  }
});

const authenticateAdminSocket = () => {
  const token =
    typeof window !== "undefined" ? localStorage.getItem("adminToken") : null;
  if (token && socket.connected) {
    socket.emit("authenticate", { token });
  }
};

socket.on("connect", authenticateAdminSocket);

if (typeof window !== "undefined") {
  window.addEventListener("authChanged", authenticateAdminSocket);
  window.addEventListener("storage", authenticateAdminSocket);
}

export default socket;
