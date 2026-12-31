"use client";

import { useEffect, useState } from "react";
import { SpotlightCard } from "./SpotlightCard";

interface TelemetryItem {
  target: number;
  label: string;
}

const TELEMETRY_ITEMS: TelemetryItem[] = [
  { target: 13, label: "Jenis komponen kanvas" },
  { target: 28, label: "Tool untuk agen AI" },
  { target: 5, label: "Template analisis" },
  { target: 2, label: "Format impor data" },
];

export function TelemetryStrip() {
  const [counts, setCounts] = useState<number[]>(() =>
    TELEMETRY_ITEMS.map((item) => item.target),
  );

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (prefersReducedMotion) return;

    const durationMs = 950;
    let startTime = 0;
    let rafId = 0;

    const tick = (now: number) => {
      if (!startTime) startTime = now;
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);

      setCounts(
        TELEMETRY_ITEMS.map((item) => Math.max(1, Math.round(item.target * eased))),
      );

      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="mt-20 grid grid-cols-2 divide-y divide-[#2A2D28] overflow-hidden rounded-2xl border border-[#2A2D28] bg-[#141513] text-left shadow-[0_20px_54px_rgba(15,23,42,0.28)] sm:mt-28 md:grid-cols-4 md:divide-x md:divide-y-0">
      {TELEMETRY_ITEMS.map((item, index) => (
        <SpotlightCard
          key={item.label}
          className="p-6 transition-colors duration-200 hover:bg-[#1B1D1A] sm:p-7"
        >
          <p className="text-2xl font-semibold tracking-tight text-white tabular-nums sm:text-[32px]">
            {counts[index]}
          </p>
          <p className="mt-1.5 text-xs font-medium text-[#9EA39A]">
            {item.label}
          </p>
        </SpotlightCard>
      ))}
    </div>
  );
}
