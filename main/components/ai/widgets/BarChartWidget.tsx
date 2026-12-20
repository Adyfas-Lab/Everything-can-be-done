"use client";

import { useState } from "react";
import {
  CHART_NEGATIVE_COLOR,
  formatCompactRupiah,
  formatMetricValue,
  getChartSeriesColor,
} from "@/lib/ai-ui/format";
import type { BarChartWidgetProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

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

  const seriesColor = (index: number) =>
    singleSeries ? "var(--accent)" : getChartSeriesColor(index);

  return (
    <WidgetCardShell
      title={title}
      subtitle={subtitle}
      loading={loading}
      error={error}
      empty={isEmpty}
      emptyMessage="Belum ada data grafik untuk dibandingkan."
      badge={
        <span className="text-xs font-normal text-ink-muted">
          {categories.length} kategori
        </span>
      }
    >
      <div className="space-y-3">
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-2 text-xs">
          {hoveredIdx !== null && categories[hoveredIdx] ? (
            <>
              <span className="font-medium text-ink">
                {categories[hoveredIdx]}
              </span>
              <div className="flex flex-wrap items-center gap-3">
                {series.map((s) => {
                  const val = s.values[hoveredIdx] ?? 0;
                  return (
                    <span
                      key={s.name}
                      className={`font-medium tabular-nums ${
                        val < 0 ? "text-danger" : "text-ink"
                      }`}
                    >
                      {formatMetricValue(val, unit)}
                    </span>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <span className="font-normal text-ink-secondary">
                {series[0]?.name ?? "Perbandingan"}
              </span>
              {!singleSeries && (
                <div className="flex flex-wrap items-center gap-3">
                  {series.map((s, sIdx) => (
                    <span
                      key={s.name}
                      className="inline-flex items-center gap-1.5 font-normal text-ink-secondary"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: seriesColor(sIdx) }}
                      />
                      {s.name}
                    </span>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div className="relative h-32 border-b border-line-strong px-1 pt-2">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 bottom-0 flex flex-col justify-between"
          >
            <div className="border-t border-line" />
            <div className="border-t border-line" />
            <div className="border-t border-line" />
          </div>
          <div className="relative flex h-full items-end gap-3">
            {categories.map((cat, idx) => (
              <button
                type="button"
                key={`${cat}-${idx}`}
                onClick={() =>
                  setHoveredIdx((prev) => (prev === idx ? null : idx))
                }
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                aria-label={`${cat}: ${series.map((s) => `${s.name} ${formatMetricValue(s.values[idx] ?? 0, unit)}`).join(", ")}`}
                className="flex h-full min-w-0 flex-1 items-end justify-center gap-1.5 border-0 bg-transparent p-0"
              >
                {series.map((s, sIdx) => {
                  const val = s.values[idx] ?? 0;
                  const pct = Math.min(
                    100,
                    (Math.abs(val) / maxAbs) * 100,
                  );
                  const barColor =
                    val < 0 ? CHART_NEGATIVE_COLOR : seriesColor(sIdx);

                  return (
                    <div
                      key={`${s.name}-${idx}`}
                      title={`${cat} (${s.name}): ${formatMetricValue(val, unit)}`}
                      className="w-full max-w-7 rounded-t-[4px] transition-opacity duration-150 hover:opacity-80"
                      style={{
                        height: pct === 0 ? "0%" : `${Math.max(2, pct)}%`,
                        backgroundColor: barColor,
                      }}
                    />
                  );
                })}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs font-normal text-ink-secondary">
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
