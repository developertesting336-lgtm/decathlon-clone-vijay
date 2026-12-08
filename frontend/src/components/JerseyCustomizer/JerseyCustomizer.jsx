import React from "react";
import "./JerseyCustomizer.css";

const JerseyCustomizer = ({
  product,
  basePrice = 0,
  value,
  onChange,
  previewImageUrl,
}) => {
  const config = product?.customizationConfig;
  if (!config?.isCustomizable) return null;

  const maxNameLength = Number(config.maxNameLength) || 12;
  const minNumber = config.minNumber !== undefined ? Number(config.minNumber) : 1;
  const maxNumber = config.maxNumber !== undefined ? Number(config.maxNumber) : 99;
  const basePrintFee = Math.max(0, Number(config.customizationFee || 0));
  const patches = Array.isArray(config.availablePatches)
    ? config.availablePatches
    : [];

  const selectedPatchObj = patches.find(
    (p) => p.name.toLowerCase() === String(value.patch || "").toLowerCase(),
  );
  const patchFee = selectedPatchObj ? Math.max(0, Number(selectedPatchObj.price || 0)) : 0;
  const hasNameOrNumber = Boolean(value.playerName?.trim() || value.playerNumber?.trim());
  const customizationTotal = value.isCustomized
    ? (hasNameOrNumber ? basePrintFee : 0) + patchFee
    : 0;

  const textColor = config.previewConfig?.textColor || "#FFFFFF";
  const fontStyle = config.previewConfig?.fontStyle || "athletic";
  const previewSrc = config.previewConfig?.backImage || previewImageUrl;

  const handleToggleMode = (enableCustom) => {
    if (!enableCustom) {
      onChange({
        isCustomized: false,
        playerName: "",
        playerNumber: "",
        patch: "",
      });
    } else {
      onChange({
        ...value,
        isCustomized: true,
      });
    }
  };

  const handleNameChange = (e) => {
    const cleaned = e.target.value
      .toUpperCase()
      .replace(/[^A-Z0-9 .'-]/g, "")
      .slice(0, maxNameLength);
    onChange({ ...value, isCustomized: true, playerName: cleaned });
  };

  const handleNumberChange = (e) => {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 3);
    onChange({ ...value, isCustomized: true, playerNumber: digits });
  };

  const handlePatchChange = (patchName) => {
    onChange({
      ...value,
      isCustomized: true,
      patch: value.patch === patchName ? "" : patchName,
    });
  };

  return (
    <div className="jersey-customizer-card">
      <div className="jc-header">
        <div>
          <span className="jc-eyebrow">Official Club Printing</span>
          <h4 className="jc-title">Customise Your Jersey</h4>
        </div>
        {basePrintFee > 0 && (
          <span className="jc-fee-pill">
            +₹{basePrintFee.toLocaleString("en-IN")}
          </span>
        )}
      </div>

      <div className="jc-mode-tabs">
        <button
          type="button"
          className={`jc-mode-btn ${!value.isCustomized ? "active" : ""}`}
          onClick={() => handleToggleMode(false)}
        >
          Standard (No Print)
        </button>
        <button
          type="button"
          className={`jc-mode-btn ${value.isCustomized ? "active" : ""}`}
          onClick={() => handleToggleMode(true)}
        >
          Custom Name &amp; Number
        </button>
      </div>

      {value.isCustomized && (
        <div className="jc-body">
          {/* LIVE BACK-OF-JERSEY PREVIEW */}
          <div className="jc-preview-box">
            {previewSrc ? (
              <img src={previewSrc} alt="Jersey Back Preview" className="jc-preview-img" />
            ) : (
              <div className="jc-preview-placeholder" />
            )}
            <div
              className={`jc-preview-overlay jc-font-${fontStyle}`}
              style={{ color: textColor }}
            >
              <div className="jc-preview-name">
                {value.playerName || "YOUR NAME"}
              </div>
              <div className="jc-preview-number">
                {value.playerNumber || "10"}
              </div>
            </div>
            {value.patch && (
              <span className="jc-preview-patch-badge">{value.patch}</span>
            )}
          </div>

          {/* INPUTS */}
          <div className="jc-inputs">
            <div className="jc-field">
              <div className="jc-field-top">
                <label htmlFor="jc-player-name">Player Name</label>
                <span className="jc-char-count">
                  {(value.playerName || "").length}/{maxNameLength}
                </span>
              </div>
              <input
                id="jc-player-name"
                type="text"
                value={value.playerName || ""}
                onChange={handleNameChange}
                placeholder="e.g. SAKA, KOHLI, MESSI"
                maxLength={maxNameLength}
              />
            </div>

            <div className="jc-field">
              <div className="jc-field-top">
                <label htmlFor="jc-player-number">Squad Number</label>
                <span className="jc-char-count">
                  {minNumber}–{maxNumber}
                </span>
              </div>
              <input
                id="jc-player-number"
                type="text"
                inputMode="numeric"
                value={value.playerNumber || ""}
                onChange={handleNumberChange}
                placeholder={`e.g. 7 (${minNumber}-${maxNumber})`}
              />
            </div>

            {patches.length > 0 && (
              <div className="jc-field">
                <label>Optional Sleeve / League Patch</label>
                <div className="jc-patch-list">
                  {patches.map((p) => {
                    const active = value.patch === p.name;
                    return (
                      <button
                        key={p.name}
                        type="button"
                        className={`jc-patch-btn ${active ? "active" : ""}`}
                        onClick={() => handlePatchChange(p.name)}
                      >
                        <span>{p.name}</span>
                        <span>
                          {Number(p.price) > 0
                            ? `+₹${Number(p.price).toLocaleString("en-IN")}`
                            : "Free"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="jc-price-breakdown">
              <div className="jc-price-row">
                <span>Jersey Base Price</span>
                <span>₹{Number(basePrice || 0).toLocaleString("en-IN")}</span>
              </div>
              <div className="jc-price-row">
                <span>Customisation Fee</span>
                <span>+₹{customizationTotal.toLocaleString("en-IN")}</span>
              </div>
              <div className="jc-price-row total">
                <span>Total Unit Price</span>
                <span>
                  ₹{Number(basePrice + customizationTotal).toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            <p className="jc-policy-note">
              Note: Customised jerseys are printed to order and cannot be returned or exchanged unless defective.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default JerseyCustomizer;
