const GUEST_CART_KEY = "guest_cart";

export const getGuestCart = () => {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error("Error reading guest cart:", err);
    return [];
  }
};

export const saveGuestCart = (cartItems) => {
  try {
    const validItems = Array.isArray(cartItems) ? cartItems : [];
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(validItems));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("cartUpdated"));
    }
  } catch (err) {
    console.error("Error saving guest cart:", err);
  }
};

const buildGuestCustomizationKey = (customization) => {
  if (!customization || !customization.isCustomized) return "";
  const n = String(customization.playerName || "").trim().toUpperCase();
  const num = String(customization.playerNumber || "").trim();
  const p = String(customization.patch || "").trim().toUpperCase();
  if (!n && !num && !p) return "";
  return `${n}|${num}|${p}`;
};

export const addToGuestCart = (
  product,
  size = "",
  color = "",
  quantity = 1,
  customization = null,
) => {
  if (!product || !product._id) {
    return { success: false, message: "Invalid product" };
  }

  const pId = String(product._id);
  const addQty = Math.max(1, Number(quantity) || 1);
  const stock = Number(product.stock ?? 99);

  if (stock <= 0) {
    return { success: false, message: "Product is currently out of stock" };
  }

  const customizationKey = buildGuestCustomizationKey(customization);
  const normalizedCustomization = customizationKey
    ? {
        isCustomized: true,
        playerName: String(customization.playerName || "").trim().toUpperCase(),
        playerNumber: String(customization.playerNumber || "").trim(),
        patch: String(customization.patch || "").trim(),
        extraFee: Math.max(0, Number(customization.extraFee || 0)),
      }
    : {
        isCustomized: false,
        playerName: "",
        playerNumber: "",
        patch: "",
        extraFee: 0,
      };

  const items = getGuestCart();
  const existingIndex = items.findIndex(
    (item) =>
      String(item.productId || item.product?._id) === pId &&
      String(item.size || "") === String(size || "") &&
      String(item.customizationKey || "") === customizationKey
  );

  if (existingIndex > -1) {
    const currentQty = Number(items[existingIndex].quantity || 1);
    const newQty = Math.min(stock, currentQty + addQty);
    if (newQty === currentQty && currentQty >= stock) {
      return { success: false, message: `Maximum available stock (${stock}) reached` };
    }
    items[existingIndex].quantity = newQty;
    // ensure product details are updated
    items[existingIndex].product = {
      ...items[existingIndex].product,
      ...product,
    };
  } else {
    items.push({
      productId: pId,
      product: {
        _id: pId,
        name: product.name,
        price: product.price,
        discountPrice: product.discountPrice,
        images: product.images,
        brand: product.brand,
        stock: product.stock,
        size: product.size,
        color: product.color,
      },
      size: size || "",
      color: color || "",
      quantity: Math.min(stock, addQty),
      customization: normalizedCustomization,
      customizationKey,
    });
  }

  saveGuestCart(items);
  return { success: true, message: "Added to cart successfully!" };
};

export const updateGuestCartQuantity = (
  productId,
  size = "",
  newQty = 1,
  customizationKey = undefined,
) => {
  const pId = String(productId);
  const qty = Number(newQty);
  let items = getGuestCart();

  const matchesItem = (item) =>
    String(item.productId || item.product?._id) === pId &&
    String(item.size || "") === String(size || "") &&
    (customizationKey === undefined ||
      String(item.customizationKey || "") === String(customizationKey || ""));

  if (qty <= 0) {
    items = items.filter((item) => !matchesItem(item));
  } else {
    const index = items.findIndex(matchesItem);
    if (index > -1) {
      const stock = Number(items[index].product?.stock ?? 99);
      items[index].quantity = Math.min(stock, qty);
    }
  }

  saveGuestCart(items);
  return items;
};

export const updateGuestCartSize = (
  productId,
  oldSize = "",
  newSize = "",
  customizationKey = undefined,
) => {
  const pId = String(productId);
  const items = getGuestCart();

  const itemToUpdateIndex = items.findIndex(
    (item) =>
      String(item.productId || item.product?._id) === pId &&
      String(item.size || "") === String(oldSize || "") &&
      (customizationKey === undefined ||
        String(item.customizationKey || "") === String(customizationKey || ""))
  );

  if (itemToUpdateIndex === -1) return items;

  const targetKey = String(items[itemToUpdateIndex].customizationKey || "");

  // Check if target item with newSize AND same customizationKey already exists
  const existingTargetIndex = items.findIndex(
    (item, idx) =>
      idx !== itemToUpdateIndex &&
      String(item.productId || item.product?._id) === pId &&
      String(item.size || "") === String(newSize || "") &&
      String(item.customizationKey || "") === targetKey
  );

  if (existingTargetIndex > -1) {
    // Merge
    const stock = Number(items[existingTargetIndex].product?.stock ?? 99);
    items[existingTargetIndex].quantity = Math.min(
      stock,
      Number(items[existingTargetIndex].quantity || 1) +
        Number(items[itemToUpdateIndex].quantity || 1)
    );
    items.splice(itemToUpdateIndex, 1);
  } else {
    items[itemToUpdateIndex].size = newSize || "";
  }

  saveGuestCart(items);
  return items;
};

export const updateGuestCartCustomization = (
  productId,
  size = "",
  oldCustomizationKey = "",
  customization = null,
) => {
  const pId = String(productId);
  const items = getGuestCart();
  const index = items.findIndex(
    (item) =>
      String(item.productId || item.product?._id) === pId &&
      String(item.size || "") === String(size || "") &&
      String(item.customizationKey || "") === String(oldCustomizationKey || ""),
  );
  if (index === -1) return items;

  const target = items[index];
  const product = target.product || {};
  const config = product.customizationConfig || {};
  const playerName = String(customization?.playerName || "").trim().toUpperCase();
  const playerNumber = String(customization?.playerNumber || "").trim();
  const patch = String(customization?.patch || "").trim();
  const isCustomized = Boolean(
    customization?.isCustomized && (playerName || playerNumber || patch),
  );

  let extraFee = 0;
  if (isCustomized) {
    const baseFee =
      playerName || playerNumber ? Math.max(0, Number(config.customizationFee || 0)) : 0;
    const matchedPatch = (config.availablePatches || []).find(
      (p) => String(p?.name || "").trim().toLowerCase() === patch.toLowerCase(),
    );
    const patchFee = matchedPatch ? Math.max(0, Number(matchedPatch.price || 0)) : 0;
    extraFee = Math.round((baseFee + patchFee) * 100) / 100;
  }

  const nextCustom = isCustomized
    ? { isCustomized: true, playerName, playerNumber, patch, extraFee }
    : { isCustomized: false, playerName: "", playerNumber: "", patch: "", extraFee: 0 };

  target.customization = nextCustom;
  target.customizationKey = buildGuestCustomizationKey(nextCustom);
  saveGuestCart(items);
  return items;
};

export const removeFromGuestCart = (
  productId,
  size = "",
  customizationKey = undefined,
) => {
  const pId = String(productId);
  const items = getGuestCart().filter(
    (item) =>
      !(
        String(item.productId || item.product?._id) === pId &&
        String(item.size || "") === String(size || "") &&
        (customizationKey === undefined ||
          String(item.customizationKey || "") === String(customizationKey || ""))
      )
  );
  saveGuestCart(items);
  return items;
};

export const clearGuestCart = () => {
  try {
    localStorage.removeItem(GUEST_CART_KEY);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("cartUpdated"));
    }
  } catch (err) {
    console.error("Error clearing guest cart:", err);
  }
};

export const getGuestCartCount = () => {
  const items = getGuestCart();
  return items.reduce((total, item) => total + (Number(item.quantity) || 1), 0);
};
