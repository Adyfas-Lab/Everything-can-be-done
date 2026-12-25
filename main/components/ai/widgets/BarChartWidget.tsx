"use client";

import { useMemo } from "react";
import { ChartJsChart } from "@/components/ai/charts/ChartJsChart";
import { buildBarChartModel } from "@/lib/ai-ui/chart-model";
import type { BarChartWidgetProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

export function BarChartWidget({
  title,
  subtitle,
  categories,
  series,
  unit,
  mode = "grouped",
  showLegend,
  loading,
  error,
}: BarChartWidgetProps) {
  const isEmpty = categories.length === 0 || series.length === 0;
  const model = useMemo(
    () =>
      buildBarChartModel({
        title,
        categories,
        series,
        unit,
        mode,
      }),
    [title, categories, series, unit, mode],
  );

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
      <ChartJsChart
        model={model}
        heightClassName={mode === "horizontal" ? "h-64" : "h-56"}
        showLegend={showLegend}
      />
    </WidgetCardShell>
  );
}
