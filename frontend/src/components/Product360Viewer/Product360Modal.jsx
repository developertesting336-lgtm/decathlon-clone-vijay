import React, { useEffect } from "react";
import { FiX } from "react-icons/fi";
import Product360Viewer from "./Product360Viewer";
import "./Product360Viewer.css";

const Product360Modal = ({
  isOpen,
  onClose,
  productName,
  view360,
  resolveImageUrl,
}) => {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEsc = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="p360-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${productName} 360 degree viewer`}
      onClick={onClose}
    >
      <div
        className="p360-modal-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p360-modal-header">
          <h3>{productName} — 360° View</h3>
          <button
            type="button"
            className="p360-modal-close"
            onClick={onClose}
            aria-label="Close 360 viewer"
          >
            <FiX />
          </button>
        </div>

        <Product360Viewer
          frames={view360?.frames || []}
          productName={productName}
          autoRotate={Boolean(view360?.autoRotate)}
          spinSpeedMs={view360?.spinSpeedMs || 80}
          defaultFrame={view360?.defaultFrame || 0}
          resolveImageUrl={resolveImageUrl}
          isModal
        />
      </div>
    </div>
  );
};

export default Product360Modal;
