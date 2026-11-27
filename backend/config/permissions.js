export const ADMIN_STAFF_ROLES = [
  "admin",
  "manager",
  "support",
  "fulfillment",
  "finance",
];

export const ALL_USER_ROLES = ["user", ...ADMIN_STAFF_ROLES];

export const ROLE_LABELS = {
  user: "Customer",
  admin: "Admin",
  manager: "Manager",
  support: "Support",
  fulfillment: "Fulfillment",
  finance: "Finance",
};

export const PERMISSION_CATALOG = {
  dashboard: {
    label: "Dashboard",
    actions: ["view"],
  },
  products: {
    label: "Products",
    actions: ["view", "create", "edit", "delete", "bulk"],
  },
  categories: {
    label: "Categories",
    actions: ["view", "create", "edit", "delete", "reorder"],
  },
  sizeGuides: {
    label: "Size Guides",
    actions: ["view", "create", "edit", "delete"],
  },
  reviews: {
    label: "Reviews",
    actions: ["view", "moderate", "reply", "delete"],
  },
  stockAlerts: {
    label: "Stock Alerts",
    actions: ["view", "notify"],
  },
  orders: {
    label: "Orders & Refunds",
    actions: ["view", "updateStatus", "refund"],
  },
  coupons: {
    label: "Coupons",
    actions: ["view", "create", "edit", "delete"],
  },
  offers: {
    label: "Offers & Deals",
    actions: ["view", "create", "edit", "delete"],
  },
  banners: {
    label: "Hero Banners",
    actions: ["view", "create", "edit", "delete"],
  },
  support: {
    label: "Customer Support",
    actions: ["view", "manage", "reply"],
  },
  aiKnowledge: {
    label: "AI Knowledge Base",
    actions: ["view", "create", "edit", "delete"],
  },
  users: {
    label: "Users & Roles",
    actions: ["view", "manageRoles"],
  },
  auditLogs: {
    label: "Audit Logs",
    actions: ["view"],
  },
  sessions: {
    label: "Session Management",
    actions: ["view", "revoke"],
  },
  notifications: {
    label: "Notifications",
    actions: ["view", "manage"],
  },
};

export const ROLE_PRESETS = {
  admin: Object.fromEntries(
    Object.entries(PERMISSION_CATALOG).map(([mod, cfg]) => [mod, [...cfg.actions]])
  ),
  manager: {
    dashboard: ["view"],
    products: ["view", "create", "edit", "delete", "bulk"],
    categories: ["view", "create", "edit", "delete", "reorder"],
    sizeGuides: ["view", "create", "edit", "delete"],
    reviews: ["view", "moderate", "reply", "delete"],
    stockAlerts: ["view", "notify"],
    orders: ["view", "updateStatus", "refund"],
    coupons: ["view", "create", "edit", "delete"],
    offers: ["view", "create", "edit", "delete"],
    banners: ["view", "create", "edit", "delete"],
    support: ["view", "manage", "reply"],
    aiKnowledge: ["view", "create", "edit", "delete"],
    users: ["view"],
    notifications: ["view", "manage"],
  },
  support: {
    dashboard: ["view"],
    reviews: ["view", "moderate", "reply"],
    orders: ["view"],
    support: ["view", "manage", "reply"],
    aiKnowledge: ["view", "create", "edit"],
    users: ["view"],
    notifications: ["view", "manage"],
  },
  fulfillment: {
    dashboard: ["view"],
    products: ["view", "edit"],
    stockAlerts: ["view", "notify"],
    orders: ["view", "updateStatus"],
    notifications: ["view", "manage"],
  },
  finance: {
    dashboard: ["view"],
    orders: ["view", "refund"],
    coupons: ["view", "create", "edit", "delete"],
    offers: ["view", "create", "edit", "delete"],
    notifications: ["view", "manage"],
  },
};

export const isStaffRole = (role) => ADMIN_STAFF_ROLES.includes(role);

/**
 * Sanitize a custom permissions object against PERMISSION_CATALOG.
 */
export const sanitizePermissions = (raw) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const clean = {};
  for (const [mod, cfg] of Object.entries(PERMISSION_CATALOG)) {
    if (Array.isArray(raw[mod])) {
      const allowed = raw[mod].filter((act) => cfg.actions.includes(act));
      if (allowed.length > 0) {
        clean[mod] = [...new Set(allowed)];
      }
    }
  }
  return clean;
};

/**
 * Resolve effective permissions map for a user.
 * Admin always receives full permissions; other staff roles use custom overrides if set,
 * otherwise fall back to ROLE_PRESETS[role].
 */
export const resolveEffectivePermissions = (user) => {
  if (!user || !isStaffRole(user.role)) {
    return {};
  }
  if (user.role === "admin") {
    return ROLE_PRESETS.admin;
  }
  if (
    user.permissions &&
    typeof user.permissions === "object" &&
    Object.keys(user.permissions).length > 0
  ) {
    return sanitizePermissions(user.permissions) || {};
  }
  return ROLE_PRESETS[user.role] || {};
};

/**
 * Check if a user has permission to perform `action` in `module`.
 */
export const hasPermission = (user, moduleName, action = "view") => {
  if (!user || !isStaffRole(user.role)) return false;
  if (user.role === "admin") return true;
  const effective = resolveEffectivePermissions(user);
  const actions = effective[moduleName];
  return Array.isArray(actions) && actions.includes(action);
};
