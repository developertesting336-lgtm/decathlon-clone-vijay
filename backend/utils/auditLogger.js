import AuditLog from "../models/AuditLog.js";

export const extractClientIp = (req) => {
  if (!req) return "";
  const forwarded = req.headers?.["x-forwarded-for"];
  let ip = "";
  if (typeof forwarded === "string" && forwarded.trim()) {
    ip = forwarded.split(",")[0].trim();
  } else {
    ip = req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || "";
  }
  return String(ip).replace(/^::ffff:/, "");
};

export const logAudit = async ({
  req = null,
  actor = null,
  action,
  module,
  targetType = "",
  targetId = "",
  targetLabel = "",
  changes = null,
  status = "success",
}) => {
  try {
    if (!action || !module) return null;

    const resolvedActor = actor || req?.user || {};
    const actorId = resolvedActor._id || resolvedActor.id || null;

    return await AuditLog.create({
      actorId,
      actorName: resolvedActor.name || "",
      actorEmail: resolvedActor.email || "",
      actorRole: resolvedActor.role || "",
      action,
      module,
      targetType,
      targetId: targetId ? String(targetId) : "",
      targetLabel,
      changes,
      ipAddress: extractClientIp(req),
      userAgent: String(req?.headers?.["user-agent"] || "").slice(0, 300),
      status,
    });
  } catch (error) {
    console.warn("AuditLog write failed:", error.message);
    return null;
  }
};
