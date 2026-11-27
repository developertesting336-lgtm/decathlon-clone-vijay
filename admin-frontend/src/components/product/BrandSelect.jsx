import React, { useEffect, useMemo, useRef, useState } from "react";
import { MdCheck, MdKeyboardArrowDown, MdSearch } from "react-icons/md";

const DEFAULT_BRANDS = [
  "Decathlon",
  "Kalenji",
  "Kiprun",
  "Kipsta",
  "Quechua",
  "Forclaz",
  "Domyos",
  "Btwin",
  "Rockrider",
  "Van Rysel",
  "Nabaiji",
  "Artengo",
  "Inesis",
  "Wedze",
  "Simond",
  "Solognac",
  "Tarmak",
  "Newfeel",
  "Tribord",
  "Olaian",
  "Outshock",
  "Oxelo",
  "Perfly",
  "Pongori",
  "Subea",
  "Caperlan",
  "Itiwit",
  "Nyamba",
  "Nike",
  "Adidas",
  "Puma",
];

const BrandSelect = ({ value = "", options = [], onChange }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const mergedBrands = useMemo(() => {
    const map = new Map();
    [...DEFAULT_BRANDS, ...options, value].forEach((item) => {
      const trimmed = String(item || "").trim();
      if (trimmed && !map.has(trimmed.toLowerCase())) {
        map.set(trimmed.toLowerCase(), trimmed);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [options, value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return mergedBrands;
    return mergedBrands.filter((b) => b.toLowerCase().includes(q));
  }, [mergedBrands, query]);

  const exactMatch = mergedBrands.some(
    (b) => b.toLowerCase() === query.trim().toLowerCase()
  );

  const selectBrand = (brandName) => {
    if (onChange) onChange(brandName);
    setOpen(false);
    setQuery("");
  };

  return (
    <div
      className={`multiselect-container ${open ? "open" : ""}`}
      ref={containerRef}
    >
      <div
        className="multiselect-box"
        onClick={() => setOpen((prev) => !prev)}
        tabIndex={0}
      >
        <div className="multiselect-text">
          {value ? (
            <span className="multiselect-value">{value}</span>
          ) : (
            <span className="multiselect-placeholder">Select Brand</span>
          )}
        </div>
        <MdKeyboardArrowDown
          className={`multiselect-arrow ${open ? "rotate" : ""}`}
        />
      </div>

      {open && (
        <div className="multiselect-dropdown">
          <div
            className="multiselect-search-box"
            onClick={(e) => e.stopPropagation()}
          >
            <MdSearch className="multiselect-search-icon" />
            <input
              type="text"
              placeholder="Search or add brand..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="multiselect-options">
            {filtered.map((brand) => {
              const selected =
                value.trim().toLowerCase() === brand.toLowerCase();
              return (
                <div
                  key={brand}
                  className={`multiselect-option ${selected ? "selected" : ""}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectBrand(brand);
                  }}
                >
                  <div
                    className={`multiselect-checkbox ${selected ? "checked" : ""}`}
                  >
                    {selected && <MdCheck />}
                  </div>
                  <span className="multiselect-option-label">{brand}</span>
                </div>
              );
            })}

            {query.trim() && !exactMatch && (
              <div
                className="multiselect-option"
                style={{ color: "#2563eb", fontWeight: 600 }}
                onClick={(e) => {
                  e.stopPropagation();
                  selectBrand(query.trim());
                }}
              >
                + Use "{query.trim()}"
              </div>
            )}

            {filtered.length === 0 && !query.trim() && (
              <div className="multiselect-empty">No brands available</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default BrandSelect;
