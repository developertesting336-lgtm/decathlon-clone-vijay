import AuditLog from "../models/AuditLog.js";

export const getAuditLogs = async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const skip = (page - 1) * limit;

    const filter = {};
    if (req.query.module && req.query.module !== "all") {
      filter.module = String(req.query.module).trim();
    }
    if (req.query.action && req.query.action !== "all") {
      filter.action = String(req.query.action).trim();
    }
    if (req.query.status && req.query.status !== "all") {
      filter.status = String(req.query.status).trim();
    }
    if (req.query.actorId) {
      filter.actorId = req.query.actorId;
    }
    if (req.query.startDate || req.query.endDate) {
      filter.createdAt = {};
      if (req.query.startDate) {
        filter.createdAt.$gte = new Date(req.query.startDate);
      }
      if (req.query.endDate) {
        const end = new Date(req.query.endDate);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }
    if (req.query.search && req.query.search.trim()) {
      const rx = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [
        { actorName: rx },
        { actorEmail: rx },
        { action: rx },
        { module: rx },
        { targetLabel: rx },
        { targetId: rx },
        { ipAddress: rx },
      ];
    }

    const [logs, total] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AuditLog.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Get Audit Logs Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to fetch audit logs",
    });
  }
};
