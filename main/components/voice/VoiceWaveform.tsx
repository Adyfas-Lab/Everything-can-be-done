"use client";

import { useEffect, useRef } from "react";

type VoiceWaveformProps = {
  analyser: AnalyserNode | null;
  active: boolean;
  bars?: number;
  /** Deterministic levels (0..1) for static/reduced-motion/showcase fixtures. */
  levels?: number[];
  className?: string;
};

const DEFAULT_LEVEL = 0.12;

export function VoiceWaveform({
  analyser,
  active,
  bars = 9,
  levels,
  className = "",
}: VoiceWaveformProps) {
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    const els = barRefs.current.slice(0, bars);
    if (els.length === 0) return;

    const applyLevels = (values: number[]) => {
      els.forEach((el, index) => {
        if (!el) return;
        const raw = values[index % values.length] ?? DEFAULT_LEVEL;
        const level = Math.min(1, Math.max(0.08, raw));
        el.style.transform = `scaleY(${level.toFixed(3)})`;
      });
    };

    const fixture = Array.from({ length: bars }, (_, index) => {
      if (!levels || levels.length === 0) return DEFAULT_LEVEL;
      return levels[index % levels.length];
    });

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (!active || !analyser || reducedMotion) {
      applyLevels(fixture);
      return;
    }

    const data = new Uint8Array(analyser.frequencyBinCount);
    const previous = new Array<number>(bars).fill(DEFAULT_LEVEL);
    let frame = 0;

    const tick = () => {
      analyser.getByteFrequencyData(data);
      const binCount = data.length;
      const next: number[] = [];

      for (let index = 0; index < bars; index++) {
        const start = Math.floor(
          Math.pow(index / bars, 1.6) * binCount,
        );
        const end = Math.max(
          start + 1,
          Math.floor(Math.pow((index + 1) / bars, 1.6) * binCount),
        );
        let sum = 0;
        let count = 0;
        for (let bin = start; bin < end && bin < binCount; bin++) {
          sum += data[bin];
          count++;
        }
        const raw = count > 0 ? sum / count / 255 : 0;
        const normalized = Math.min(1, Math.pow(raw, 0.7) * 1.8);
        const smoothed = previous[index] * 0.6 + normalized * 0.4;
        previous[index] = smoothed;
        next.push(Math.max(0.1, smoothed));
      }

      applyLevels(next);
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [active, analyser, bars, levels]);

  return (
    <div
      aria-hidden="true"
      className={`flex h-6 flex-none items-center gap-[3px] ${className}`}
    >
      {Array.from({ length: bars }, (_, index) => (
        <span
          key={index}
          ref={(el) => {
            barRefs.current[index] = el;
          }}
          className="h-5 w-[3px] origin-center rounded-full bg-accent will-change-transform"
          style={{ transform: `scaleY(${DEFAULT_LEVEL})` }}
        />
      ))}
    </div>
  );
}
