"use client";

import { useMemo } from "react";
import { ChartJsChart } from "@/components/ai/charts/ChartJsChart";
import { buildLineChartModel } from "@/lib/ai-ui/chart-model";
import type { LineChartWidgetProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

export function LineChartWidget({
  title,
  subtitle,
  labels,
  series,
  unit,
  area,
  targetSeries,
  forecastStartIndex,
  showLegend,
  loading,
  error,
}: LineChartWidgetProps) {
  const isEmpty = labels.length === 0 || series.length === 0;
  const model = useMemo(
    () =>
      buildLineChartModel({
        title,
        labels,
        series,
        unit,
        area,
        targetSeries,
        forecastStartIndex,
      }),
    [title, labels, series, unit, area, targetSeries, forecastStartIndex],
  );

  return (
    <WidgetCardShell
      title={title}
      subtitle={subtitle}
      loading={loading}
      error={error}
      empty={isEmpty}
      emptyMessage="Belum ada data deret waktu untuk grafik garis."
      badge={
        <span className="text-xs font-normal text-ink-muted">
          {labels.length} periode
        </span>
      }
    >
      <ChartJsChart
        model={model}
        heightClassName="h-56"
        showLegend={showLegend}
      />
    </WidgetCardShell>
  );
}
