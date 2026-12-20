"use client";

import { useState } from "react";
import { formatCompactRupiah, formatMetricValue } from "@/lib/ai-ui/format";
import type { BarChartWidgetProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

const SERIES_COLORS = ["#cbdcf8", "#4285f4", "#18865b", "#6366f1"];

export function BarChartWidget({
  title,
  subtitle,
  categories,
  series,
  unit,
  loading,
  error,
}: BarChartWidgetProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const allValues = series.flatMap((s) => s.values);
  const maxAbs = Math.max(
    1,
    ...allValues.map((v) => (Number.isFinite(v) ? Math.abs(v) : 0)),
  );

  const isEmpty = categories.length === 0 || series.length === 0;
  const singleSeries = series.length === 1;

  return (
    <WidgetCardShell
      title={title}
      subtitle={subtitle}
      loading={loading}
      error={error}
      empty={isEmpty}
      emptyMessage="Belum ada data grafik untuk dibandingkan."
      badge={
        <span className="text-[11px] font-normal text-[#646d7a]">
          {categories.length} item
        </span>
      }
    >
      <div className="space-y-3">
        {hoveredIdx !== null && categories[hoveredIdx] ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-[#f5f7fa] px-2.5 py-1.5 text-[12px]">
            <span className="font-medium text-[#17191c]">
              {categories[hoveredIdx]}
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              {series.map((s) => {
                const val = s.values[hoveredIdx] ?? 0;
                return (
                  <span
                    key={s.name}
                    className={`font-medium tabular-nums ${
                      val < 0 ? "text-rose-700" : "text-[#14704b]"
                    }`}
                  >
                    {formatMetricValue(val, unit)}
                  </span>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#646d7a]">
            <span className="font-normal">{series[0]?.name ?? "Perbandingan"}</span>
            <div className="flex items-center gap-2.5">
              {series.map((s, sIdx) => (
                <span
                  key={s.name}
                  className="inline-flex items-center gap-1.5 text-[11px] font-normal"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor:
                        singleSeries && sIdx === 0
                          ? "#4285f4"
                          : SERIES_COLORS[sIdx % SERIES_COLORS.length],
                    }}
                  />
                  {s.name}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="flex h-[116px] items-end gap-3 border-b border-[#eef1f5] px-1 pt-2">
          {categories.map((cat, idx) => (
            <button
              type="button"
              key={`${cat}-${idx}`}
              onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              aria-label={`${cat}: ${series.map((s) => `${s.name} ${formatMetricValue(s.values[idx] ?? 0, unit)}`).join(", ")}`}
              className="flex h-full min-w-0 flex-1 items-end justify-center gap-1 rounded-t-md border-0 bg-transparent p-0"
            >
              {series.map((s, sIdx) => {
                const val = s.values[idx] ?? 0;
                const pct = Math.max(
                  10,
                  Math.min(100, (Math.abs(val) / maxAbs) * 100),
                );
                const isNegative = val < 0;
                const barColor = isNegative
                  ? "#e11d48"
                  : singleSeries
                    ? idx % 2 === 1
                      ? "#4285f4"
                      : "#cbdcf8"
                    : SERIES_COLORS[sIdx % SERIES_COLORS.length];

                return (
                  <div
                    key={`${s.name}-${idx}`}
                    title={`${cat} (${s.name}): ${formatMetricValue(val, unit)}`}
                    className="w-full max-w-[28px] rounded-t-[5px] transition-all duration-200 hover:opacity-85"
                    style={{
                      height: `${pct}%`,
                      backgroundColor: barColor,
                    }}
                  />
                );
              })}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] font-normal text-[#646d7a]">
          {categories.map((cat, idx) => (
            <div
              key={`lbl-${cat}-${idx}`}
              className="min-w-0 flex-1 truncate text-center"
              title={`${cat}: ${formatCompactRupiah(series[0]?.values[idx] ?? 0)}`}
            >
              {cat}
            </div>
          ))}
        </div>
      </div>
    </WidgetCardShell>
  );
}
