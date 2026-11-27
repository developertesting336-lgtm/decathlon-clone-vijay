export const ALLOWED_IMAGE_ACCEPT =
  ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

export const validateAllowedProductImages = (files = []) => {
  const valid = [];
  const rejected = [];

  for (const file of files) {
    const mime = (file?.type || "").toLowerCase();
    const name = file?.name || "";
    const isBlockedType =
      mime === "image/svg+xml" ||
      mime === "image/gif" ||
      /\.(svg|gif)$/i.test(name);

    if (
      !isBlockedType &&
      (ALLOWED_IMAGE_MIMES.has(mime) || ALLOWED_IMAGE_EXT.test(name))
    ) {
      valid.push(file);
    } else {
      rejected.push(name || "Unknown file");
    }
  }

  return { valid, rejected };
};

export const computeSyncedPricing = (field, rawValue, prev) => {
  const next = { ...prev, [field]: rawValue };

  if (field === "price") {
    const p = Number(rawValue);
    const pct = Number(prev.discountPercent);
    const dp = Number(prev.discountPrice);

    if (rawValue === "" || !Number.isFinite(p) || p <= 0) {
      return next;
    }

    if (prev.discountPercent !== "" && Number.isFinite(pct) && pct > 0 && pct <= 100) {
      next.discountPrice = String(Math.round(p * (1 - pct / 100) * 100) / 100);
    } else if (prev.discountPrice !== "" && Number.isFinite(dp) && dp > 0 && dp <= p) {
      next.discountPercent = String(Math.round(((p - dp) / p) * 100));
    }
    return next;
  }

  if (field === "discountPercent") {
    const p = Number(prev.price);
    if (rawValue === "") {
      next.discountPrice = "";
      return next;
    }
    const pct = Math.max(0, Math.min(100, Number(rawValue)));
    if (!Number.isFinite(pct)) return next;
    next.discountPercent = String(pct);
    if (Number.isFinite(p) && p > 0) {
      next.discountPrice =
        pct > 0 ? String(Math.round(p * (1 - pct / 100) * 100) / 100) : "";
    }
    return next;
  }

  if (field === "discountPrice") {
    const p = Number(prev.price);
    if (rawValue === "") {
      next.discountPercent = "";
      return next;
    }
    const dp = Number(rawValue);
    if (Number.isFinite(p) && p > 0 && Number.isFinite(dp) && dp >= 0 && dp <= p) {
      next.discountPercent = String(Math.round(((p - dp) / p) * 100));
    }
    return next;
  }

  return next;
};
