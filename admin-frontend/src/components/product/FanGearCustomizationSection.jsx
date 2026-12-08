import React from "react";
import { MdAdd, MdDelete } from "react-icons/md";

const SPORT_SUGGESTIONS = [
  "Football",
  "Cricket",
  "Basketball",
  "Formula 1",
  "Rugby",
  "Tennis",
  "Badminton",
];

const LEAGUE_SUGGESTIONS = [
  "Premier League",
  "La Liga",
  "UEFA Champions League",
  "Serie A",
  "Bundesliga",
  "IPL",
  "ISL",
  "NBA",
  "ICC International",
];

const MERCH_TYPES = [
  "",
  "Jersey",
  "Training Kit",
  "Scarf",
  "Cap",
  "Hoodie",
  "Accessory",
];

const KIT_TYPES = ["", "Home", "Away", "Third", "Goalkeeper"];

export const DEFAULT_CUSTOMIZATION_CONFIG = {
  isCustomizable: false,
  customizationFee: 499,
  maxNameLength: 12,
  minNumber: 1,
  maxNumber: 99,
  availablePatches: [],
  previewConfig: {
    backImage: "",
    textColor: "#FFFFFF",
    fontStyle: "athletic",
  },
};

const FanGearCustomizationSection = ({
  formData,
  onFieldChange,
  customizationConfig,
  onCustomizationChange,
}) => {
  const config = customizationConfig || DEFAULT_CUSTOMIZATION_CONFIG;
  const patches = Array.isArray(config.availablePatches)
    ? config.availablePatches
    : [];

  const updateConfig = (patchObj) => {
    onCustomizationChange({
      ...config,
      ...patchObj,
    });
  };

  const updatePreview = (patchObj) => {
    updateConfig({
      previewConfig: {
        ...(config.previewConfig || DEFAULT_CUSTOMIZATION_CONFIG.previewConfig),
        ...patchObj,
      },
    });
  };

  const handleAddPatch = () => {
    updateConfig({
      availablePatches: [...patches, { name: "", price: 199, image: "" }],
    });
  };

  const handlePatchChange = (index, field, value) => {
    const next = patches.map((p, idx) =>
      idx === index
        ? { ...p, [field]: field === "price" ? Number(value || 0) : value }
        : p,
    );
    updateConfig({ availablePatches: next });
  };

  const handleRemovePatch = (index) => {
    updateConfig({
      availablePatches: patches.filter((_, idx) => idx !== index),
    });
  };

  return (
    <>
      <section className="form-section">
        <div className="section-title">
          <h2>Fan Gear &amp; Team Merchandise</h2>
          <span>Optional metadata for Team &amp; League filters</span>
        </div>

        <div className="form-grid">
          <div className="form-group">
            <label>Sport</label>
            <input
              type="text"
              name="sport"
              list="fangear-sport-options"
              value={formData.sport || ""}
              onChange={onFieldChange}
              placeholder="e.g. Football, Cricket, Basketball"
            />
            <datalist id="fangear-sport-options">
              {SPORT_SUGGESTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          <div className="form-group">
            <label>League / Tournament</label>
            <input
              type="text"
              name="league"
              list="fangear-league-options"
              value={formData.league || ""}
              onChange={onFieldChange}
              placeholder="e.g. Premier League, IPL, NBA"
            />
            <datalist id="fangear-league-options">
              {LEAGUE_SUGGESTIONS.map((l) => (
                <option key={l} value={l} />
              ))}
            </datalist>
          </div>

          <div className="form-group">
            <label>Team / Club</label>
            <input
              type="text"
              name="team"
              value={formData.team || ""}
              onChange={onFieldChange}
              placeholder="e.g. Arsenal, CSK, Real Madrid"
            />
          </div>

          <div className="form-group">
            <label>Merchandise Type</label>
            <select
              name="merchType"
              value={formData.merchType || ""}
              onChange={onFieldChange}
            >
              <option value="">None (Standard Product)</option>
              {MERCH_TYPES.filter(Boolean).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Kit Type</label>
            <select
              name="kitType"
              value={formData.kitType || ""}
              onChange={onFieldChange}
            >
              <option value="">N/A</option>
              {KIT_TYPES.filter(Boolean).map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Season</label>
            <input
              type="text"
              name="season"
              value={formData.season || ""}
              onChange={onFieldChange}
              placeholder="e.g. 2025/26 or 2026"
            />
          </div>
        </div>
      </section>

      <section className="form-section">
        <div className="section-title">
          <h2>Jersey Customization</h2>
          <span>Allow customers to print Player Name, Number &amp; Patches</span>
        </div>

        <div className="form-grid">
          <div className="form-group full-width">
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "10px",
                cursor: "pointer",
                fontWeight: 600,
              }}
            >
              <input
                type="checkbox"
                checked={Boolean(config.isCustomizable)}
                onChange={(e) =>
                  updateConfig({ isCustomizable: e.target.checked })
                }
              />
              Enable Jersey Name &amp; Number Customization
            </label>
          </div>

          {config.isCustomizable && (
            <>
              <div className="form-group">
                <label>Customization Print Fee (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={config.customizationFee ?? 0}
                  onChange={(e) =>
                    updateConfig({ customizationFee: Number(e.target.value || 0) })
                  }
                />
              </div>

              <div className="form-group">
                <label>Max Name Length</label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={config.maxNameLength ?? 12}
                  onChange={(e) =>
                    updateConfig({
                      maxNameLength: Math.min(
                        20,
                        Math.max(1, Number(e.target.value || 12)),
                      ),
                    })
                  }
                />
              </div>

              <div className="form-group">
                <label>Min Squad Number</label>
                <input
                  type="number"
                  min="0"
                  max="999"
                  value={config.minNumber ?? 1}
                  onChange={(e) =>
                    updateConfig({ minNumber: Number(e.target.value || 0) })
                  }
                />
              </div>

              <div className="form-group">
                <label>Max Squad Number</label>
                <input
                  type="number"
                  min="0"
                  max="999"
                  value={config.maxNumber ?? 99}
                  onChange={(e) =>
                    updateConfig({ maxNumber: Number(e.target.value || 99) })
                  }
                />
              </div>

              <div className="form-group">
                <label>Print Text Color</label>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <input
                    type="color"
                    value={config.previewConfig?.textColor || "#FFFFFF"}
                    onChange={(e) => updatePreview({ textColor: e.target.value })}
                    style={{ width: "44px", height: "38px", padding: "2px" }}
                  />
                  <input
                    type="text"
                    value={config.previewConfig?.textColor || "#FFFFFF"}
                    onChange={(e) => updatePreview({ textColor: e.target.value })}
                    placeholder="#FFFFFF"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Print Font Style</label>
                <select
                  value={config.previewConfig?.fontStyle || "athletic"}
                  onChange={(e) => updatePreview({ fontStyle: e.target.value })}
                >
                  <option value="athletic">Athletic Block</option>
                  <option value="classic">Classic Serif</option>
                  <option value="modern">Modern Sans</option>
                </select>
              </div>

              <div className="form-group full-width">
                <label>Back-of-Jersey Preview Image URL (Optional)</label>
                <input
                  type="text"
                  value={config.previewConfig?.backImage || ""}
                  onChange={(e) => updatePreview({ backImage: e.target.value })}
                  placeholder="https://... (falls back to first product image if blank)"
                />
              </div>

              <div className="form-group full-width">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "8px",
                  }}
                >
                  <label style={{ margin: 0 }}>Optional Sleeve / League Patches</label>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={handleAddPatch}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      padding: "6px 12px",
                      fontSize: "13px",
                    }}
                  >
                    <MdAdd /> Add Patch
                  </button>
                </div>

                {patches.length === 0 ? (
                  <small>No patches configured. Click "Add Patch" to offer optional badges.</small>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {patches.map((patch, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 140px auto",
                          gap: "8px",
                          alignItems: "center",
                        }}
                      >
                        <input
                          type="text"
                          placeholder="Patch name (e.g. Premier League Badge)"
                          value={patch.name}
                          onChange={(e) =>
                            handlePatchChange(idx, "name", e.target.value)
                          }
                        />
                        <input
                          type="number"
                          min="0"
                          placeholder="Fee (₹)"
                          value={patch.price}
                          onChange={(e) =>
                            handlePatchChange(idx, "price", e.target.value)
                          }
                        />
                        <button
                          type="button"
                          onClick={() => handleRemovePatch(idx)}
                          title="Remove patch"
                          style={{
                            background: "#fee2e2",
                            color: "#b91c1c",
                            border: "none",
                            borderRadius: "6px",
                            padding: "8px",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                          }}
                        >
                          <MdDelete />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    </>
  );
};

export default FanGearCustomizationSection;
