import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/adminMiddleware.js";
import { getAuditLogs } from "../controllers/auditController.js";

const router = express.Router();

router.get("/", authMiddleware, requirePermission("auditLogs", "view"), getAuditLogs);

export default router;
