import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import Product360Viewer from "./Product360Viewer";
import Product360Modal from "./Product360Modal";

const SAMPLE_FRAMES = [
  "frame1.webp",
  "frame2.webp",
  "frame3.webp",
  "frame4.webp",
  "frame5.webp",
  "frame6.webp",
];

describe("Product360Viewer", () => {
  test("renders initial frame, angle badge, and steps through frames", () => {
    render(
      <Product360Viewer
        frames={SAMPLE_FRAMES}
        productName="Test Helmet"
        resolveImageUrl={(f) => `/uploads/${f}`}
      />
    );

    const img = screen.getByRole("img", { name: /Test Helmet 360° view/i });
    expect(img).toHaveAttribute("src", "/uploads/frame1.webp");
    expect(screen.getByText("0°")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Rotate right/i }));
    expect(img).toHaveAttribute("src", "/uploads/frame2.webp");
    expect(screen.getByText("60°")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Rotate left/i }));
    expect(img).toHaveAttribute("src", "/uploads/frame1.webp");
  });

  test("supports keyboard navigation and zoom toggle", () => {
    render(
      <Product360Viewer
        frames={SAMPLE_FRAMES}
        productName="Test Helmet"
      />
    );

    const slider = screen.getByRole("slider", { name: /Test Helmet 360 degree viewer/i });
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(slider).toHaveAttribute("aria-valuenow", "1");

    const zoomBtn = screen.getByRole("button", { name: /Zoom in/i });
    fireEvent.click(zoomBtn);
    expect(screen.getByRole("button", { name: /Zoom out/i })).toBeInTheDocument();
  });

  test("Product360Modal opens and closes on Escape", () => {
    const onClose = jest.fn();
    render(
      <Product360Modal
        isOpen
        onClose={onClose}
        productName="Test Helmet"
        view360={{ frames: SAMPLE_FRAMES, spinSpeedMs: 80, autoRotate: false }}
      />
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
