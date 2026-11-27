import React from "react";
import { MdDelete } from "react-icons/md";

export const buildVariantCombinations = (
  sizeText = "",
  colorText = "",
  existingVariants = [],
  defaultPrice = 0,
  defaultStock = 0
) => {
  const sizes = String(sizeText)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const colors = String(colorText)
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);

  if (sizes.length === 0 && colors.length === 0) {
    return [];
  }

  const sizeList = sizes.length > 0 ? sizes : [""];
  const colorList = colors.length > 0 ? colors : [""];

  const existingMap = new Map();
  (existingVariants || []).forEach((v) => {
    const key = `${(v.color || "").toLowerCase()}__${(v.size || "").toLowerCase()}`;
    existingMap.set(key, v);
  });

  const combos = [];
  colorList.forEach((color) => {
    sizeList.forEach((size) => {
      const key = `${color.toLowerCase()}__${size.toLowerCase()}`;
      const prev = existingMap.get(key);
      combos.push({
        color,
        size,
        price:
          prev && prev.price !== undefined && prev.price !== ""
            ? prev.price
            : Number(defaultPrice) || 0,
        stock:
          prev && prev.stock !== undefined && prev.stock !== ""
            ? prev.stock
            : Number(defaultStock) || 0,
        sku: prev?.sku || "",
      });
    });
  });

  return combos;
};

const VariantMatrix = ({ variants = [], onChange }) => {
  if (!Array.isArray(variants) || variants.length === 0) {
    return null;
  }

  const totalStock = variants.reduce(
    (sum, v) => sum + (Number(v.stock) || 0),
    0
  );

  const handleVariantFieldChange = (index, field, val) => {
    const updated = variants.map((v, idx) =>
      idx === index
        ? {
            ...v,
            [field]:
              field === "sku"
                ? val
                : val === ""
                ? ""
                : Math.max(0, Number(val)),
          }
        : v
    );
    onChange(updated);
  };

  const handleRemoveVariant = (index) => {
    onChange(variants.filter((_, idx) => idx !== index));
  };

  return (
    <div className="variant-matrix-box">
      <div className="variant-matrix-header">
        <div>
          <strong>Variant Inventory Matrix ({variants.length})</strong>
          <small>
            Total Stock across variants: <strong>{totalStock}</strong>
          </small>
        </div>
      </div>

      <div className="variant-matrix-table-wrap">
        <table className="variant-matrix-table">
          <thead>
            <tr>
              <th>Variant (Color / Size)</th>
              <th>Price (₹)</th>
              <th>Stock</th>
              <th>SKU (Optional)</th>
              <th style={{ width: 44 }}></th>
            </tr>
          </thead>
          <tbody>
            {variants.map((v, idx) => {
              const label =
                [v.color, v.size].filter(Boolean).join(" / ") || `Variant ${idx + 1}`;
              return (
                <tr key={`${v.color}-${v.size}-${idx}`}>
                  <td>
                    <span className="variant-label-pill">{label}</span>
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      value={v.price}
                      onChange={(e) =>
                        handleVariantFieldChange(idx, "price", e.target.value)
                      }
                      className="variant-cell-input"
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      value={v.stock}
                      onChange={(e) =>
                        handleVariantFieldChange(idx, "stock", e.target.value)
                      }
                      className="variant-cell-input"
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      value={v.sku || ""}
                      placeholder="Auto / SKU"
                      onChange={(e) =>
                        handleVariantFieldChange(idx, "sku", e.target.value)
                      }
                      className="variant-cell-input"
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="variant-remove-btn"
                      title="Remove variant"
                      onClick={() => handleRemoveVariant(idx)}
                    >
                      <MdDelete size={16} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default VariantMatrix;
