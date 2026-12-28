"use client";

import { useEffect, useRef } from "react";

const GLYPHS = [".", ":", "+", "/", "#", "@"] as const;
const CELL_W = 14;
const CELL_H = 18;
const FRAME_INTERVAL_MS = 50;

const BAND_BG_STYLE = {
  background:
    "radial-gradient(ellipse 85% 70% at 50% 42%, #3375E6 0%, #4285F4 60%, #5B95F5 100%), #4285F4",
};

const HERO_VIGNETTE_STYLE = {
  background:
    "radial-gradient(ellipse 58% 54% at 50% 40%, rgba(26, 78, 192, 0.82) 0%, rgba(66, 133, 244, 0.25) 58%, rgba(66, 133, 244, 0) 100%), linear-gradient(to bottom, rgba(43, 107, 224, 0.25) 0%, rgba(66, 133, 244, 0) 18%, rgba(247, 247, 248, 0) 68%, #F7F7F8 84%, #F7F7F8 100%)",
};

const CTA_VIGNETTE_STYLE = {
  background:
    "radial-gradient(ellipse 56% 52% at 50% 48%, rgba(43, 107, 224, 0.78) 0%, rgba(66, 133, 244, 0.3) 60%, rgba(66, 133, 244, 0) 100%), linear-gradient(to bottom, rgba(43, 107, 224, 0.25) 0%, rgba(66, 133, 244, 0) 20%, rgba(20, 21, 19, 0.35) 100%)",
};

interface AsciiBackdropProps {
  variant: "hero" | "cta";
}

export function AsciiBackdrop({ variant }: AsciiBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let cols = 0;
    let rows = 0;
    let mouseX = -9999;
    let mouseY = -9999;
    let phase = 0;
    let lastTick = 0;
    let rafId = 0;

    const drawFrame = () => {
      const width = cols * CELL_W;
      const height = rows * CELL_H;
      ctx.clearRect(0, 0, width, height);
      ctx.font = '12px "JetBrains Mono", monospace';
      ctx.textBaseline = "top";

      const cx = width * 0.5;
      const cy = height * 0.45;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * CELL_W;
          const y = r * CELL_H;

          const dx = (x - cx) / (width * 0.52 || 1);
          const dy = (y - cy) / (height * 0.55 || 1);
          const centerDist = Math.sqrt(dx * dx + dy * dy);

          const wave =
            Math.sin(c * 0.16 + phase * 0.9) * Math.cos(r * 0.19 - phase * 0.5) +
            Math.sin((c + r) * 0.11 + phase * 0.4) * 0.5;

          const mdx = x - mouseX;
          const mdy = y - mouseY;
          const mouseBoost =
            Math.max(0, 1 - Math.sqrt(mdx * mdx + mdy * mdy) / 140) * 0.45;

          const edgeDensity = Math.min(
            1,
            Math.max(0.06, (centerDist - 0.28) * 0.95),
          );
          const intensity =
            edgeDensity * (0.55 + 0.45 * ((wave + 1.5) / 3)) + mouseBoost;

          if (intensity < 0.22) continue;

          const glyphIndex = Math.min(
            GLYPHS.length - 1,
            Math.max(0, Math.floor(((wave + 1.5) / 3) * GLYPHS.length)),
          );
          const alpha = Math.min(0.42, Math.max(0.05, intensity * 0.34));
          ctx.fillStyle = `rgba(205, 224, 255, ${alpha.toFixed(3)})`;
          ctx.fillText(GLYPHS[glyphIndex], x, y);
        }
      }
    };

    const resize = () => {
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(rect.width / CELL_W);
      rows = Math.ceil(rect.height / CELL_H);
      drawFrame();
    };

    const loop = (ts: number) => {
      if (ts - lastTick >= FRAME_INTERVAL_MS) {
        phase += 0.08;
        drawFrame();
        lastTick = ts;
      }
      rafId = window.requestAnimationFrame(loop);
    };

    const handleMouseMove = (event: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouseX = event.clientX - rect.left;
      mouseY = event.clientY - rect.top;
    };

    const handleMouseLeave = () => {
      mouseX = -9999;
      mouseY = -9999;
    };

    const observer = new ResizeObserver(resize);
    observer.observe(parent);
    parent.addEventListener("mousemove", handleMouseMove);
    parent.addEventListener("mouseleave", handleMouseLeave);

    resize();
    if (!prefersReducedMotion) {
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      observer.disconnect();
      parent.removeEventListener("mousemove", handleMouseMove);
      parent.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, []);

  return (
    <>
      <div
        aria-hidden="true"
        style={BAND_BG_STYLE}
        className="pointer-events-none absolute inset-0 z-0"
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1] h-full w-full"
      />
      <div
        aria-hidden="true"
        style={variant === "hero" ? HERO_VIGNETTE_STYLE : CTA_VIGNETTE_STYLE}
        className="pointer-events-none absolute inset-0 z-[2]"
      />
    </>
  );
}
