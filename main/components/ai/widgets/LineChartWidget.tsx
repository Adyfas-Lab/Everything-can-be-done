"use client";

import { useState } from "react";
import {
  formatCompactRupiah,
  formatMetricValue,
  getChartSeriesColor,
} from "@/lib/ai-ui/format";
import type { LineChartWidgetProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

export function LineChartWidget({
  title,
  subtitle,
  labels,
  series,
  unit,
  loading,
  error,
}: LineChartWidgetProps) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const isEmpty = labels.length === 0 || series.length === 0;

  const width = 460;
  const height = 160;
  const padX = 22;
  const padY = 18;

  const values = series.flatMap((s) => s.values);
  const minVal = Math.min(0, ...values);
  const maxVal = Math.max(1, ...values);
  const span = Math.max(1, maxVal - minVal);

  const getX = (index: number) => {
    if (labels.length <= 1) return width / 2;
    return padX + (index / (labels.length - 1)) * (width - padX * 2);
  };

  const getY = (val: number) => {
    const ratio = (val - minVal) / span;
    return height - padY - ratio * (height - padY * 2);
  };

  const activeLabel = activeIdx !== null && labels[activeIdx] ? labels[activeIdx] : null;
  const activeValue =
    activeIdx !== null ? (series[0]?.values[activeIdx] ?? 0) : 0;

  return (
    <WidgetCardShell
      title={title}
      subtitle={subtitle}
      loading={loading}
      error={error}
      empty={isEmpty}
      emptyMessage="Belum ada data deret waktu untuk grafik garis."
      badge={
        activeLabel ? (
          <span className="text-xs font-medium tabular-nums text-ink">
            {activeLabel}:{" "}
            {unit === "rupiah"
              ? formatCompactRupiah(activeValue)
              : formatMetricValue(activeValue, unit)}
          </span>
        ) : null
      }
    >
      <div className="w-full">
        {series.length > 1 && (
          <div className="mb-3 flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
            {series.map((s, index) => (
              <span key={s.name} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: getChartSeriesColor(index) }}
                />
                {s.name}
              </span>
            ))}
          </div>
        )}

        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-44 w-full overflow-visible"
          role="img"
          aria-label={title}
        >
          {[0.25, 0.5, 0.75].map((step) => {
            const y = padY + step * (height - padY * 2);
            return (
              <line
                key={step}
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="var(--line)"
              />
            );
          })}

          {series.map((s, sIdx) => {
            const color = getChartSeriesColor(sIdx);
            const points = s.values
              .map((val, idx) => `${getX(idx)},${getY(val)}`)
              .join(" ");

            return (
              <g key={s.name}>
                <polyline
                  fill="none"
                  stroke={color}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={points}
                />
                {s.values.map((val, idx) => (
                  <circle
                    key={`${s.name}-${idx}`}
                    cx={getX(idx)}
                    cy={getY(val)}
                    r={activeIdx === idx ? 4.5 : 3}
                    fill={activeIdx === idx ? "var(--surface)" : color}
                    stroke={color}
                    strokeWidth={2}
                    className="cursor-pointer"
                    onClick={() =>
                      setActiveIdx((prev) => (prev === idx ? null : idx))
                    }
                    onMouseEnter={() => setActiveIdx(idx)}
                    onMouseLeave={() => setActiveIdx(null)}
                  />
                ))}
              </g>
            );
          })}
        </svg>

        <div className="mt-2 flex items-center justify-between px-2 text-xs font-normal text-ink-secondary">
          {labels.map((label, idx) => (
            <button
              type="button"
              key={`${label}-${idx}`}
              onClick={() =>
                setActiveIdx((prev) => (prev === idx ? null : idx))
              }
              className={`rounded-md px-1 py-0.5 text-xs transition-colors ${
                activeIdx === idx
                  ? "font-medium text-accent"
                  : "font-normal text-ink-secondary hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </WidgetCardShell>
  );
}
