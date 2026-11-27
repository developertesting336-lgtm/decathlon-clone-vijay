import { hasPermission, isStaffRole } from "../config/permissions.js";

const adminMiddleware = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      message: "Authentication required",
    });
  }

  if (!isStaffRole(req.user.role)) {
    return res.status(403).json({
      message: "Staff or Admin access required",
    });
  }

  next();
};

/**
 * Granular module & action permission middleware.
 * Usage: router.post("/", authMiddleware, requirePermission("products", "create"), createProduct)
 */
export const requirePermission = (moduleName, action = "view") => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    if (!isStaffRole(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Staff or Admin access required",
      });
    }

    if (!hasPermission(req.user, moduleName, action)) {
      return res.status(403).json({
        success: false,
        message: `Access denied: requires '${moduleName}:${action}' permission`,
      });
    }

    next();
  };
};

export default adminMiddleware;
