"use client";

import { useMemo } from "react";
import { ChartJsChart } from "@/components/ai/charts/ChartJsChart";
import { buildVarianceBridgeModel } from "@/lib/ai-ui/chart-model";
import type { VarianceBridgeWidgetProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

export function VarianceBridgeWidget({
  title,
  subtitle,
  steps,
  unit = "rupiah",
  loading,
  error,
}: VarianceBridgeWidgetProps) {
  const isEmpty = steps.length === 0;
  const model = useMemo(
    () => buildVarianceBridgeModel({ title, steps, unit }),
    [title, steps, unit],
  );

  return (
    <WidgetCardShell
      title={title}
      subtitle={subtitle}
      loading={loading}
      error={error}
      empty={isEmpty}
      emptyMessage="Belum ada data varians untuk ditampilkan."
      badge={
        <span className="text-xs font-normal text-ink-muted">
          {steps.length} langkah
        </span>
      }
    >
      <ChartJsChart model={model} heightClassName="h-60" showLegend={false} />
    </WidgetCardShell>
  );
}
