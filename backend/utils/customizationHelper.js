/**
 * Helpers for validating, normalizing, and pricing jersey customizations.
 */

const ALLOWED_NAME_REGEX = /^[A-Z0-9 .'-]*$/;

export const buildCustomizationKey = ({
  isCustomized = false,
  playerName = "",
  playerNumber = "",
  patch = "",
} = {}) => {
  if (!isCustomized) return "";
  const cleanName = String(playerName || "").trim().toUpperCase();
  const cleanNum = String(playerNumber || "").trim();
  const cleanPatch = String(patch || "").trim().toUpperCase();
  if (!cleanName && !cleanNum && !cleanPatch) return "";
  return `${cleanName}|${cleanNum}|${cleanPatch}`;
};

export const validateAndPriceCustomization = (product, rawCustomization) => {
  if (!rawCustomization || typeof rawCustomization !== "object") {
    return {
      customization: {
        isCustomized: false,
        playerName: "",
        playerNumber: "",
        patch: "",
        extraFee: 0,
      },
      customizationKey: "",
    };
  }

  const playerName = String(rawCustomization.playerName || "")
    .trim()
    .toUpperCase();
  const playerNumber = String(rawCustomization.playerNumber || "").trim();
  const patch = String(rawCustomization.patch || "").trim();

  const hasAnyCustomValue = Boolean(playerName || playerNumber || patch);
  const wantsCustom = Boolean(rawCustomization.isCustomized) || hasAnyCustomValue;

  if (!wantsCustom || !hasAnyCustomValue) {
    return {
      customization: {
        isCustomized: false,
        playerName: "",
        playerNumber: "",
        patch: "",
        extraFee: 0,
      },
      customizationKey: "",
    };
  }

  const config = product?.customizationConfig || {};
  if (!config.isCustomizable) {
    const err = new Error("This product does not support jersey customization");
    err.statusCode = 400;
    throw err;
  }

  const maxNameLength = Number(config.maxNameLength) > 0 ? Number(config.maxNameLength) : 12;
  if (playerName) {
    if (playerName.length > maxNameLength) {
      const err = new Error(`Player name must be at most ${maxNameLength} characters`);
      err.statusCode = 400;
      throw err;
    }
    if (!ALLOWED_NAME_REGEX.test(playerName)) {
      const err = new Error(
        "Player name can only contain letters, numbers, spaces, hyphens, periods, and apostrophes",
      );
      err.statusCode = 400;
      throw err;
    }
  }

  if (playerNumber) {
    if (!/^\d+$/.test(playerNumber)) {
      const err = new Error("Player number must contain digits only");
      err.statusCode = 400;
      throw err;
    }
    const numVal = Number(playerNumber);
    const minNum = config.minNumber !== undefined ? Number(config.minNumber) : 1;
    const maxNum = config.maxNumber !== undefined ? Number(config.maxNumber) : 99;
    if (numVal < minNum || numVal > maxNum) {
      const err = new Error(`Player number must be between ${minNum} and ${maxNum}`);
      err.statusCode = 400;
      throw err;
    }
  }

  let matchedPatchName = "";
  let patchFee = 0;
  if (patch) {
    const availablePatches = Array.isArray(config.availablePatches)
      ? config.availablePatches
      : [];
    const matchedPatch = availablePatches.find(
      (p) => String(p?.name || "").trim().toLowerCase() === patch.toLowerCase(),
    );
    if (!matchedPatch) {
      const err = new Error(`Selected patch "${patch}" is not available for this jersey`);
      err.statusCode = 400;
      throw err;
    }
    matchedPatchName = String(matchedPatch.name).trim();
    patchFee = Math.max(0, Number(matchedPatch.price || 0));
  }

  const basePrintFee =
    playerName || playerNumber ? Math.max(0, Number(config.customizationFee || 0)) : 0;
  const extraFee = Math.round((basePrintFee + patchFee) * 100) / 100;

  const customization = {
    isCustomized: true,
    playerName,
    playerNumber,
    patch: matchedPatchName,
    extraFee,
  };

  return {
    customization,
    customizationKey: buildCustomizationKey(customization),
  };
};
