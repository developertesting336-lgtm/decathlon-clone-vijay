/**
 * Resolve the effective unit price for a cart/order item, preferring a matching
 * variant's price when `product.variants` defines one for the selected color/size.
 */
export const resolveItemUnitPrice = (product, item = {}) => {
  if (!product) return 0;

  const basePrice =
    Number(product.discountPrice) > 0
      ? Number(product.discountPrice)
      : Number(product.price || 0);

  const variants = Array.isArray(product.variants) ? product.variants : [];
  if (variants.length === 0) {
    return basePrice;
  }

  const itemSize = String(item?.size || "").trim().toLowerCase();
  const itemColor = String(item?.color || "").trim().toLowerCase();

  let matched = null;

  if (itemSize || itemColor) {
    matched = variants.find((v) => {
      const vSize = String(v?.size || "").trim().toLowerCase();
      const vColor = String(v?.color || "").trim().toLowerCase();
      return vSize === itemSize && vColor === itemColor;
    });

    if (!matched && itemSize) {
      matched = variants.find((v) => {
        const vSize = String(v?.size || "").trim().toLowerCase();
        const vColor = String(v?.color || "").trim().toLowerCase();
        return vSize === itemSize && (!vColor || !itemColor);
      });
    }

    if (!matched && itemColor) {
      matched = variants.find((v) => {
        const vSize = String(v?.size || "").trim().toLowerCase();
        const vColor = String(v?.color || "").trim().toLowerCase();
        return vColor === itemColor && (!vSize || !itemSize);
      });
    }
  }

  if (matched && Number(matched.price) > 0) {
    return Number(matched.price);
  }

  return basePrice;
};
