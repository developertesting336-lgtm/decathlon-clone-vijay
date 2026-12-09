import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Md360,
  MdChevronLeft,
  MdChevronRight,
  MdCloudUpload,
  MdDelete,
  MdPause,
  MdPlayArrow,
} from "react-icons/md";
import toast from "react-hot-toast";
import {
  ALLOWED_IMAGE_ACCEPT,
  validateAllowedProductImages,
} from "./productFormHelpers";
import "./View360Section.css";

export const DEFAULT_VIEW360_CONFIG = {
  enabled: false,
  autoRotate: false,
  spinSpeedMs: 80,
  defaultFrame: 0,
};

const MAX_360_FRAMES = 36;
const MIN_360_FRAMES = 6;

const naturalSortFiles = (files) =>
  [...files].sort((a, b) =>
    (a?.name || "").localeCompare(b?.name || "", undefined, {
      numeric: true,
      sensitivity: "base",
    })
  );

const View360Section = ({
  view360Config,
  onConfigChange,
  existingFrames = [],
  onExistingFramesChange,
  newFrames = [],
  onNewFramesChange,
  resolveImageUrl,
}) => {
  const [previewIdx, setPreviewIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const dragStartXRef = useRef(null);

  const objectUrls = useMemo(
    () => newFrames.map((file) => URL.createObjectURL(file)),
    [newFrames]
  );

  useEffect(() => {
    return () => {
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [objectUrls]);

  const combinedFrames = useMemo(() => {
    const existing = existingFrames.map((url, idx) => ({
      kind: "existing",
      key: `existing-${idx}-${url}`,
      src: resolveImageUrl ? resolveImageUrl(url) : url,
      label: `Frame ${idx + 1}`,
      index: idx,
    }));
    const uploaded = newFrames.map((file, idx) => ({
      kind: "new",
      key: `new-${idx}-${file.name}`,
      src: objectUrls[idx],
      label: file.name,
      index: idx,
    }));
    return [...existing, ...uploaded];
  }, [existingFrames, newFrames, objectUrls, resolveImageUrl]);

  const totalFrames = combinedFrames.length;

  useEffect(() => {
    if (totalFrames === 0) {
      setPreviewIdx(0);
      setIsPlaying(false);
    } else if (previewIdx >= totalFrames) {
      setPreviewIdx(totalFrames - 1);
    }
  }, [totalFrames, previewIdx]);

  useEffect(() => {
    if (!isPlaying || totalFrames < 2) return undefined;
    const speed = Math.min(500, Math.max(20, Number(view360Config.spinSpeedMs || 80)));
    const timer = setInterval(() => {
      setPreviewIdx((prev) => (prev + 1) % totalFrames);
    }, speed);
    return () => clearInterval(timer);
  }, [isPlaying, totalFrames, view360Config.spinSpeedMs]);

  const handleFilesSelected = (e) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = "";
    if (selected.length === 0) return;

    const { valid, rejected } = validateAllowedProductImages(selected);
    if (rejected.length > 0) {
      toast.error(
        `Only JPG, PNG, and WEBP images are allowed. Rejected: ${rejected.join(", ")}`
      );
    }
    if (valid.length === 0) return;

    const remainingSlots = MAX_360_FRAMES - existingFrames.length - newFrames.length;
    if (remainingSlots <= 0) {
      toast.error(`Maximum ${MAX_360_FRAMES} frames allowed for 360° view`);
      return;
    }

    const sortedValid = naturalSortFiles(valid).slice(0, remainingSlots);
    if (valid.length > remainingSlots) {
      toast.error(
        `Only ${remainingSlots} more frame(s) can be added (max ${MAX_360_FRAMES})`
      );
    }

    const updatedNewFrames = [...newFrames, ...sortedValid];
    onNewFramesChange(updatedNewFrames);

    const nextTotal = existingFrames.length + updatedNewFrames.length;
    if (nextTotal >= MIN_360_FRAMES && !view360Config.enabled) {
      onConfigChange({ ...view360Config, enabled: true });
    }
  };

  const moveItem = (kind, index, direction) => {
    const target = index + direction;
    if (kind === "existing") {
      if (target < 0 || target >= existingFrames.length) return;
      const copy = [...existingFrames];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      onExistingFramesChange(copy);
    } else {
      if (target < 0 || target >= newFrames.length) return;
      const copy = [...newFrames];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      onNewFramesChange(copy);
    }
  };

  const removeItem = (kind, index) => {
    if (kind === "existing") {
      onExistingFramesChange(existingFrames.filter((_, i) => i !== index));
    } else {
      onNewFramesChange(newFrames.filter((_, i) => i !== index));
    }
  };

  const handlePointerDown = (e) => {
    if (totalFrames < 2) return;
    dragStartXRef.current = e.clientX;
    setIsPlaying(false);
  };

  const handlePointerMove = (e) => {
    if (dragStartXRef.current === null || totalFrames < 2) return;
    const dx = e.clientX - dragStartXRef.current;
    if (Math.abs(dx) >= 10) {
      const step = dx > 0 ? 1 : -1;
      setPreviewIdx((prev) => (prev + step + totalFrames) % totalFrames);
      dragStartXRef.current = e.clientX;
    }
  };

  const handlePointerUp = () => {
    dragStartXRef.current = null;
  };

  return (
    <section className="form-section view360-section">
      <div className="section-title">
        <h2>
          <Md360 style={{ verticalAlign: "middle", marginRight: 6 }} />
          360° Product Viewer
        </h2>
        <span>
          {totalFrames}/{MAX_360_FRAMES} frames (min {MIN_360_FRAMES} to enable)
        </span>
      </div>

      <div className="view360-controls-row">
        <label className="view360-checkbox">
          <input
            type="checkbox"
            checked={Boolean(view360Config.enabled)}
            disabled={totalFrames < MIN_360_FRAMES}
            onChange={(e) =>
              onConfigChange({ ...view360Config, enabled: e.target.checked })
            }
          />
          <span>Enable 360° View on Storefront</span>
        </label>

        <label className="view360-checkbox">
          <input
            type="checkbox"
            checked={Boolean(view360Config.autoRotate)}
            onChange={(e) =>
              onConfigChange({ ...view360Config, autoRotate: e.target.checked })
            }
          />
          <span>Auto-rotate on load</span>
        </label>

        <label className="view360-speed-field">
          <span>Spin speed (ms/frame)</span>
          <input
            type="number"
            min={20}
            max={500}
            step={10}
            value={view360Config.spinSpeedMs ?? 80}
            onChange={(e) =>
              onConfigChange({
                ...view360Config,
                spinSpeedMs: Number(e.target.value || 80),
              })
            }
          />
        </label>
      </div>

      <label className="upload-box">
        <input
          type="file"
          accept={ALLOWED_IMAGE_ACCEPT}
          multiple
          hidden
          onChange={handleFilesSelected}
        />
        <MdCloudUpload />
        <strong>Upload 360° Sequence Frames</strong>
        <span>
          Select {MIN_360_FRAMES}–{MAX_360_FRAMES} ordered JPG/PNG/WEBP frames
          (auto-sorted by filename, e.g. frame_01.webp → frame_24.webp)
        </span>
      </label>

      {totalFrames > 0 && (
        <div className="view360-workspace">
          <div className="view360-preview-card">
            <div
              className="view360-preview-stage"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
            >
              <img
                src={combinedFrames[previewIdx]?.src}
                alt={`360 preview frame ${previewIdx + 1}`}
                draggable={false}
              />
              <span className="view360-preview-badge">
                Frame {previewIdx + 1} / {totalFrames}
              </span>
            </div>

            <div className="view360-preview-bar">
              <button
                type="button"
                className="view360-play-btn"
                onClick={() => setIsPlaying((p) => !p)}
                disabled={totalFrames < 2}
              >
                {isPlaying ? <MdPause /> : <MdPlayArrow />}
                {isPlaying ? "Pause" : "Test Spin"}
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(0, totalFrames - 1)}
                value={previewIdx}
                onChange={(e) => {
                  setIsPlaying(false);
                  setPreviewIdx(Number(e.target.value));
                }}
              />
            </div>
          </div>

          <div className="view360-frames-grid">
            {combinedFrames.map((frame, globalIdx) => {
              const listLength =
                frame.kind === "existing"
                  ? existingFrames.length
                  : newFrames.length;
              return (
                <div
                  key={frame.key}
                  className={`view360-frame-tile ${
                    globalIdx === previewIdx ? "active" : ""
                  }`}
                  onClick={() => setPreviewIdx(globalIdx)}
                >
                  <img src={frame.src} alt={frame.label} />
                  <span className="view360-frame-num">#{globalIdx + 1}</span>
                  <div className="view360-frame-actions">
                    <button
                      type="button"
                      title="Move left"
                      disabled={frame.index === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveItem(frame.kind, frame.index, -1);
                      }}
                    >
                      <MdChevronLeft />
                    </button>
                    <button
                      type="button"
                      title="Move right"
                      disabled={frame.index === listLength - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveItem(frame.kind, frame.index, 1);
                      }}
                    >
                      <MdChevronRight />
                    </button>
                    <button
                      type="button"
                      title="Remove frame"
                      className="danger"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeItem(frame.kind, frame.index);
                      }}
                    >
                      <MdDelete />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};

export default View360Section;
