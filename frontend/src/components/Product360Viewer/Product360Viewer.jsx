import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Md360,
  MdChevronLeft,
  MdChevronRight,
  MdFullscreen,
  MdPause,
  MdPlayArrow,
  MdZoomIn,
  MdZoomOut,
} from "react-icons/md";
import "./Product360Viewer.css";

const DRAG_STEP_PX = 10;

const Product360Viewer = ({
  frames = [],
  productName = "Product",
  autoRotate = false,
  spinSpeedMs = 80,
  defaultFrame = 0,
  resolveImageUrl,
  onExpand,
  isModal = false,
}) => {
  const resolvedFrames = useMemo(
    () =>
      (Array.isArray(frames) ? frames : [])
        .filter(Boolean)
        .map((f) => (resolveImageUrl ? resolveImageUrl(f) : f)),
    [frames, resolveImageUrl]
  );

  const totalFrames = resolvedFrames.length;
  const safeDefault =
    totalFrames > 0
      ? Math.min(totalFrames - 1, Math.max(0, Number(defaultFrame || 0)))
      : 0;

  const [frameIndex, setFrameIndex] = useState(safeDefault);
  const [isPlaying, setIsPlaying] = useState(Boolean(autoRotate));
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [loadedCount, setLoadedCount] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const stageRef = useRef(null);
  const dragLastXRef = useRef(null);

  useEffect(() => {
    setFrameIndex(safeDefault);
  }, [safeDefault, totalFrames]);

  useEffect(() => {
    setIsPlaying(Boolean(autoRotate));
  }, [autoRotate]);

  // Preload all frames in the background so scrubbing never flickers
  useEffect(() => {
    if (totalFrames === 0) {
      setLoadedCount(0);
      return undefined;
    }

    let cancelled = false;
    let count = 0;
    setLoadedCount(0);

    resolvedFrames.forEach((src) => {
      const img = new Image();
      const markLoaded = () => {
        if (cancelled) return;
        count += 1;
        setLoadedCount(count);
      };
      img.onload = markLoaded;
      img.onerror = markLoaded;
      img.src = src;
    });

    return () => {
      cancelled = true;
    };
  }, [resolvedFrames, totalFrames]);

  // Auto-rotate interval
  useEffect(() => {
    if (!isPlaying || totalFrames < 2 || isDragging || isZoomed) return undefined;
    const speed = Math.min(500, Math.max(20, Number(spinSpeedMs || 80)));
    const id = setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % totalFrames);
    }, speed);
    return () => clearInterval(id);
  }, [isPlaying, totalFrames, spinSpeedMs, isDragging, isZoomed]);

  const stepFrame = useCallback(
    (delta) => {
      if (totalFrames < 2) return;
      setIsPlaying(false);
      setFrameIndex((prev) => (prev + delta + totalFrames) % totalFrames);
    },
    [totalFrames]
  );

  const handlePointerDown = (e) => {
    if (totalFrames < 2 || isZoomed) return;
    dragLastXRef.current = e.clientX;
    setIsDragging(true);
    setIsPlaying(false);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (isZoomed && stageRef.current) {
      const rect = stageRef.current.getBoundingClientRect();
      const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
      const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
      setZoomOrigin({ x, y });
      return;
    }

    if (dragLastXRef.current === null || totalFrames < 2) return;
    const dx = e.clientX - dragLastXRef.current;
    if (Math.abs(dx) >= DRAG_STEP_PX) {
      const steps = Math.trunc(dx / DRAG_STEP_PX);
      setFrameIndex((prev) => ((prev + steps) % totalFrames + totalFrames) % totalFrames);
      dragLastXRef.current += steps * DRAG_STEP_PX;
    }
  };

  const handlePointerUp = () => {
    dragLastXRef.current = null;
    setIsDragging(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepFrame(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      stepFrame(1);
    } else if (e.key === " " || e.key === "Spacebar") {
      e.preventDefault();
      setIsPlaying((p) => !p);
    }
  };

  if (totalFrames === 0) return null;

  const preloadPct = Math.min(100, Math.round((loadedCount / totalFrames) * 100));
  const angleDeg = Math.round((frameIndex / totalFrames) * 360);

  return (
    <div
      className={`p360-viewer ${isModal ? "p360-viewer--modal" : ""}`}
      onKeyDown={handleKeyDown}
    >
      <div
        ref={stageRef}
        className={`p360-stage ${isZoomed ? "is-zoomed" : ""} ${
          isDragging ? "is-dragging" : ""
        }`}
        tabIndex={0}
        role="slider"
        aria-label={`${productName} 360 degree viewer`}
        aria-valuemin={0}
        aria-valuemax={totalFrames - 1}
        aria-valuenow={frameIndex}
        aria-valuetext={`${angleDeg} degrees`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <img
          src={resolvedFrames[frameIndex]}
          alt={`${productName} 360° view (${angleDeg}°)`}
          draggable={false}
          style={
            isZoomed
              ? {
                  transform: "scale(2)",
                  transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                }
              : undefined
          }
        />

        <span className="p360-badge">
          <Md360 /> 360°
        </span>

        <span className="p360-hint">
          {isZoomed ? "Move cursor to pan" : "Drag to rotate"}
        </span>

        {preloadPct < 100 && (
          <div className="p360-preload-bar" aria-hidden="true">
            <div style={{ width: `${preloadPct}%` }} />
          </div>
        )}
      </div>

      <div className="p360-toolbar">
        <div className="p360-toolbar-group">
          <button
            type="button"
            className="p360-btn"
            onClick={() => stepFrame(-1)}
            aria-label="Rotate left"
            title="Rotate left"
          >
            <MdChevronLeft />
          </button>
          <button
            type="button"
            className="p360-btn p360-btn--primary"
            onClick={() => {
              setIsZoomed(false);
              setIsPlaying((p) => !p);
            }}
            aria-label={isPlaying ? "Pause rotation" : "Auto-rotate"}
            title={isPlaying ? "Pause" : "Auto-rotate"}
          >
            {isPlaying ? <MdPause /> : <MdPlayArrow />}
            <span>{isPlaying ? "Pause" : "Spin"}</span>
          </button>
          <button
            type="button"
            className="p360-btn"
            onClick={() => stepFrame(1)}
            aria-label="Rotate right"
            title="Rotate right"
          >
            <MdChevronRight />
          </button>
        </div>

        <input
          className="p360-scrubber"
          type="range"
          min={0}
          max={Math.max(0, totalFrames - 1)}
          value={frameIndex}
          aria-label="360 degree angle scrubber"
          onChange={(e) => {
            setIsPlaying(false);
            setFrameIndex(Number(e.target.value));
          }}
        />

        <div className="p360-toolbar-group">
          <span className="p360-angle-pill">{angleDeg}°</span>
          <button
            type="button"
            className={`p360-btn ${isZoomed ? "is-active" : ""}`}
            onClick={() => {
              setIsPlaying(false);
              setIsZoomed((z) => !z);
            }}
            aria-label={isZoomed ? "Zoom out" : "Zoom in"}
            title={isZoomed ? "Zoom out (1x)" : "Zoom in (2x)"}
          >
            {isZoomed ? <MdZoomOut /> : <MdZoomIn />}
          </button>
          {onExpand && !isModal && (
            <button
              type="button"
              className="p360-btn"
              onClick={onExpand}
              aria-label="Open fullscreen 360 view"
              title="Fullscreen"
            >
              <MdFullscreen />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default Product360Viewer;
