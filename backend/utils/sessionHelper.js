import crypto from "crypto";
import AdminSession from "../models/AdminSession.js";
import { extractClientIp } from "./auditLogger.js";

export const parseDeviceLabel = (userAgent = "") => {
  const ua = String(userAgent);
  let browser = "Browser";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/Chrome\//i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua)) browser = "Safari";

  let os = "Unknown OS";
  if (/Windows/i.test(ua)) os = "Windows";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone|iPad/i.test(ua)) os = "iOS";

  return `${browser} on ${os}`;
};

export const createAdminSession = async ({
  user,
  req,
  expiresInMs = 7 * 24 * 60 * 60 * 1000,
}) => {
  const tokenId = crypto.randomUUID();
  const userAgent = String(req?.headers?.["user-agent"] || "").slice(0, 300);

  await AdminSession.create({
    user: user._id,
    tokenId,
    ipAddress: extractClientIp(req),
    userAgent,
    deviceLabel: parseDeviceLabel(userAgent),
    isActive: true,
    lastActiveAt: new Date(),
    expiresAt: new Date(Date.now() + expiresInMs),
  });

  return tokenId;
};
