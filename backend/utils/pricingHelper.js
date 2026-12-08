/**
 * Resolve the effective unit price for a cart/order item, preferring a matching
 * variant's price when `product.variants` defines one for the selected color/size,
 * plus any server-computed jersey customization fee.
 */
export const resolveItemUnitPrice = (product, item = {}) => {
  if (!product) return 0;

  const basePrice =
    Number(product.discountPrice) > 0
      ? Number(product.discountPrice)
      : Number(product.price || 0);

  const variants = Array.isArray(product.variants) ? product.variants : [];
  let unitBase = basePrice;

  if (variants.length > 0) {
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
      unitBase = Number(matched.price);
    }
  }

  const customizationFee = item?.customization?.isCustomized
    ? Math.max(0, Number(item.customization.extraFee || 0))
    : 0;

  return Math.round((unitBase + customizationFee) * 100) / 100;
};
