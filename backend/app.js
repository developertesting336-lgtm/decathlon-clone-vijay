import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, ".env") });
import cors from "cors";
import express from "express";
import mongoose from "mongoose";
import dns from "dns";
import http from "http";
import { Server } from "socket.io";
import { initSocket } from "./socket/socketManager.js";
import jwt from "jsonwebtoken";

import adminRoutes from "./routes/adminRoutes.js";
import categoryRoutes from "./routes/categoryRoutes.js";
import sportRoutes from "./routes/sportRoutes.js";
import challengeRoutes from "./routes/challengeRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import bundleRoutes from "./routes/bundleRoutes.js";
import referralRoutes from "./routes/referralRoutes.js";
import cartRoutes from "./routes/cartRoutes.js";
import wishlistRoutes from "./routes/wishlistRoutes.js";
import addressRoutes from "./routes/addressRoutes.js";
import locationRoutes from "./routes/locationRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import { handleStripeWebhook } from "./controllers/paymentController.js";
import bannerRoutes from "./routes/bannerRoutes.js";

import registrationRoutes from "./routes/registrationRoutes.js";
import loginRoutes from "./routes/loginRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import policyRoutes from "./routes/policyRoutes.js";
import emailRoutes from "./routes/emailRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import productQuestionRoutes from "./routes/productQuestionRoutes.js";
import sizeGuideRoutes from "./routes/sizeGuideRoutes.js";
import stockNotificationRoutes from "./routes/stockNotificationRoutes.js";
import couponRoutes from "./routes/couponRoutes.js";
import giftCardRoutes from "./routes/giftCardRoutes.js";
import loyaltyRoutes from "./routes/loyaltyRoutes.js";
import supportRoutes from "./routes/supportRoutes.js";
import supportTicketRoutes from "./routes/supportTicketRoutes.js";
import offerRoutes from "./routes/offerRoutes.js";
import priceAlertRoutes from "./routes/priceAlertRoutes.js";
import recentlyViewedRoutes from "./routes/recentlyViewedRoutes.js";
import recommendationRoutes from "./routes/recommendationRoutes.js";
import visualSearchRoutes from "./routes/visualSearchRoutes.js";
import tryOnRoutes from "./routes/tryOnRoutes.js";
import auditRoutes from "./routes/auditRoutes.js";
import sessionRoutes from "./routes/sessionRoutes.js";
import { seedAiKnowledge } from "./seedAiKnowledge.js";
import { seedSupportData } from "./seedSupportData.js";

/*
========================================
DNS
========================================
*/

if (!process.env.VERCEL) {
  try {
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
  } catch (error) {
    console.warn("Could not set custom DNS servers:", error.message);
  }
}

const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  const extraOrigins = [process.env.FRONTEND_URL, process.env.ADMIN_URL].filter(Boolean);
  if (extraOrigins.includes(origin)) return true;
  try {
    const { hostname } = new URL(origin);
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname.startsWith("192.168.") ||
      hostname.endsWith(".vercel.app") ||
      hostname.endsWith(".onrender.com")
    );
  } catch {
    return false;
  }
};

const app = express();

/*
========================================
CORS
========================================
*/

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin or any localhost/vercel domain
      if (isAllowedOrigin(origin)) {
        callback(isAllowedOrigin(origin) ? null : new Error("Not allowed by CORS"), isAllowedOrigin(origin));
      } else {
        callback(isAllowedOrigin(origin) ? null : new Error("Not allowed by CORS"), isAllowedOrigin(origin));
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

const ensureDbConnected = async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    console.error("MongoDB Connection Error:", error.message);
    return res.status(500).json({
      message: "Database connection failed",
    });
  }
};

/*
========================================
STRIPE WEBHOOK (RAW BODY BEFORE JSON PARSER)
========================================
*/

app.post(
  ["/api/payment/webhook", "/payment/webhook"],
  express.raw({ type: "application/json" }),
  ensureDbConnected,
  handleStripeWebhook,
);

/*
========================================
BODY PARSER
========================================
*/

app.use(express.json({ limit: "50mb" }));

app.use(
  express.urlencoded({
    limit: "50mb",
    extended: true,
  }),
);

// Gracefully handle malformed JSON syntax errors in request bodies
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON format in request body",
    });
  }
  next(err);
});

/*
========================================
STATIC FILES
========================================
*/

app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

/*
========================================
DATABASE
========================================
*/

let mongoPromise = null;

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI environment variable is not configured");
  }

  if (!mongoPromise) {
    mongoPromise = mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 10000,
      maxPoolSize: process.env.VERCEL ? 10 : 50,
    });
  }

  try {
    await mongoPromise;
  } catch (err) {
    mongoPromise = null;
    throw err;
  }

  console.log("MongoDB Connected");
  seedAiKnowledge().catch((err) => console.error("Background AI Seed error:", err));
  seedSupportData().catch((err) => console.error("Background Support Seed error:", err));
};

/*
========================================
DATABASE MIDDLEWARE
========================================
*/

app.use(ensureDbConnected);

/*
========================================
API ROUTES
========================================
*/

app.use("/api/auth", adminRoutes);
app.use("/auth", adminRoutes);

app.use("/api/categories", categoryRoutes);
app.use("/api/sports", sportRoutes);
app.use("/sports", sportRoutes);
app.use("/api/challenges", challengeRoutes);
app.use("/challenges", challengeRoutes);

app.use("/api/products/visual-search", visualSearchRoutes);
app.use("/products/visual-search", visualSearchRoutes);

app.use("/api/try-on", tryOnRoutes);
app.use("/try-on", tryOnRoutes);

app.use("/api/products", productRoutes);

app.use("/api/bundles", bundleRoutes);
app.use("/bundles", bundleRoutes);

app.use("/api/referrals", referralRoutes);
app.use("/referrals", referralRoutes);

app.use("/api/cart", cartRoutes);

app.use("/api/wishlist", wishlistRoutes);

app.use("/api/addresses", addressRoutes);
app.use("/api/location", locationRoutes);

app.use("/api/orders", orderRoutes);

app.use("/api/payment", paymentRoutes);

app.use("/api/banners", bannerRoutes);

app.use("/api/ai", aiRoutes);
app.use("/api/policies", policyRoutes);
app.use("/api/email", emailRoutes);
app.use("/api/notifications", notificationRoutes);

app.use("/api/reviews", reviewRoutes);
app.use("/reviews", reviewRoutes);

app.use("/api/product-questions", productQuestionRoutes);
app.use("/product-questions", productQuestionRoutes);

app.use("/api/size-guides", sizeGuideRoutes);
app.use("/size-guides", sizeGuideRoutes);

app.use("/api/stock-notifications", stockNotificationRoutes);
app.use("/stock-notifications", stockNotificationRoutes);

app.use("/api/coupons", couponRoutes);
app.use("/coupons", couponRoutes);

app.use("/api/gift-cards", giftCardRoutes);
app.use("/gift-cards", giftCardRoutes);

app.use("/api/loyalty", loyaltyRoutes);
app.use("/loyalty", loyaltyRoutes);

app.use("/api/support", supportRoutes);
app.use("/support", supportRoutes);

app.use("/api/support/tickets", supportTicketRoutes);
app.use("/support/tickets", supportTicketRoutes);

app.use("/api/offers", offerRoutes);
app.use("/offers", offerRoutes);

app.use("/api/price-alerts", priceAlertRoutes);
app.use("/price-alerts", priceAlertRoutes);

app.use("/api/recently-viewed", recentlyViewedRoutes);
app.use("/recently-viewed", recentlyViewedRoutes);

app.use("/api/recommendations", recommendationRoutes);
app.use("/recommendations", recommendationRoutes);

app.use("/api/audit-logs", auditRoutes);
app.use("/api/sessions", sessionRoutes);

app.use("/products", productRoutes);

/*
========================================
USER REGISTRATION
========================================
*/

app.use("/api/registration", registrationRoutes);

/*
========================================
USER LOGIN
========================================
*/

app.use("/api/login", loginRoutes);
app.use("/api/user", userRoutes);

/*
========================================
DEFAULT ROUTE
========================================
*/

app.get("/", (req, res) => {
  res.send("Decathlon Backend Running");
});

/*
========================================
SOCKET.IO & HTTP SERVER INTEGRATION
========================================
*/

const server = http.createServer(app);

// Render.com supports persistent connections and WebSocket upgrades natively.
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => (isAllowedOrigin(origin) ? callback(null, true) : callback(new Error("Not allowed by CORS"))),
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    credentials: true,
  },
  transports: ["websocket", "polling"],
  pingTimeout: 60000,
  pingInterval: 25000,
  reconnection: true,
});

initSocket(io);

io.on("connection", (socket) => {
  console.log("✅ Socket connected:", socket.id);

  socket.on("authenticate", (data) => {
    try {
      const token = typeof data === "string" ? data : data?.token;
      if (!token) return;

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (!decoded?.id) return;

      socket.userId = decoded.id;
      socket.userRole = decoded.role;

      socket.join(`user_${decoded.id}`);

      if (decoded.role === "admin") {
        socket.join("admin_room");
      }

      socket.emit("authenticated", {
        userId: decoded.id,
        role: decoded.role,
      });

      console.log(`🔑 Socket ${socket.id} authenticated as ${decoded.role} (user_${decoded.id})`);
    } catch (err) {
      console.warn("⚠️ Socket authentication error:", err.message);
    }
  });

  socket.on("disconnect", (reason) => {
    console.log("❌ Socket disconnected:", socket.id, reason);
  });

  socket.on("error", (error) => {
    console.error("❌ Socket error:", error);
  });
});

// On Vercel, the serverless function handles all /socket.io/* HTTP requests
// via long-polling. This forwards them to the Socket.IO engine.
app.use("/socket.io", (req, res) => {
  io.engine.handleRequest(req, res);
});


/*
========================================
EXPORT APP & SERVER
========================================
*/

export { server, io, isAllowedOrigin, connectDB };
export default app;
