"use client";

import { useState } from "react";
import { formatCompactRupiah, formatMetricValue } from "@/lib/ai-ui/format";
import type { LineChartWidgetProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

const LINE_COLORS = ["#4285f4", "#10b981", "#f59e0b"];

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

  return (
    <WidgetCardShell
      title={title}
      subtitle={subtitle}
      loading={loading}
      error={error}
      empty={isEmpty}
      emptyMessage="Belum ada data deret waktu untuk grafik garis."
      badge={
        activeIdx !== null && labels[activeIdx] ? (
          <span className="rounded-full border border-[#dce6f5] bg-[#edf4ff] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[#2868d7]">
            {labels[activeIdx]}:{" "}
            {unit === "rupiah"
              ? formatCompactRupiah(series[0]?.values[activeIdx] ?? 0)
              : formatMetricValue(series[0]?.values[activeIdx] ?? 0, unit)}
          </span>
        ) : null
      }
    >
      <div className="w-full">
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
                stroke="#eef2f6"
                strokeDasharray="3 3"
              />
            );
          })}

          {series.map((s, sIdx) => {
            const color = LINE_COLORS[sIdx % LINE_COLORS.length];
            const points = s.values
              .map((val, idx) => `${getX(idx)},${getY(val)}`)
              .join(" ");

            return (
              <g key={s.name}>
                <polyline
                  fill="none"
                  stroke={color}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={points}
                />
                {s.values.map((val, idx) => (
                  <circle
                    key={`${s.name}-${idx}`}
                    cx={getX(idx)}
                    cy={getY(val)}
                    r={activeIdx === idx ? 5 : 3.5}
                    fill={activeIdx === idx ? "#ffffff" : color}
                    stroke={color}
                    strokeWidth={2}
                    className="cursor-pointer transition-all"
                    onClick={() => setActiveIdx((prev) => (prev === idx ? null : idx))}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onMouseLeave={() => setActiveIdx(null)}
                  />
                ))}
              </g>
            );
          })}
        </svg>

        <div className="mt-1.5 flex items-center justify-between px-2 text-[11px] font-normal text-[#646d7a]">
          {labels.map((label, idx) => (
            <button
              type="button"
              key={`${label}-${idx}`}
              onClick={() => setActiveIdx((prev) => (prev === idx ? null : idx))}
              className={`border-0 bg-transparent p-0 text-[11px] ${
                activeIdx === idx ? "font-medium text-[#2868d7]" : "font-normal text-[#646d7a]"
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
