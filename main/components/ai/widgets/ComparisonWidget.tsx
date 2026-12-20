"use client";

import { formatMetricValue, getToneClasses } from "@/lib/ai-ui/format";
import type { ComparisonWidgetProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

export function ComparisonWidget({
  title,
  subtitle,
  leftLabel,
  leftValue,
  rightLabel,
  rightValue,
  unit,
  differenceLabel,
  status = "netral",
  loading,
  error,
}: ComparisonWidgetProps) {
  const diff = rightValue - leftValue;
  const tone = getToneClasses(status);

  return (
    <WidgetCardShell
      title={title}
      subtitle={subtitle}
      loading={loading}
      error={error}
      badge={
        differenceLabel ? (
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${tone.text}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
            {differenceLabel}
          </span>
        ) : null
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-line bg-surface-warm p-3">
          <div className="text-xs font-normal text-ink-secondary">
            {leftLabel}
          </div>
          <div className="mt-1 text-lg leading-tight font-semibold tracking-tight tabular-nums text-ink">
            {formatMetricValue(leftValue, unit)}
          </div>
        </div>

        <div className="rounded-lg border border-line bg-surface-warm p-3">
          <div className="text-xs font-normal text-ink-secondary">
            {rightLabel}
          </div>
          <div className="mt-1 text-lg leading-tight font-semibold tracking-tight tabular-nums text-ink">
            {formatMetricValue(rightValue, unit)}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between rounded-lg border border-line bg-surface px-3 py-2.5 text-xs">
        <span className="font-normal text-ink-secondary">Selisih</span>
        <span
          className={`font-medium tabular-nums ${
            diff < 0
              ? "text-danger"
              : diff > 0
                ? "text-positive"
                : "text-ink"
          }`}
        >
          {diff > 0 ? "+" : ""}
          {formatMetricValue(diff, unit)}
        </span>
      </div>
    </WidgetCardShell>
  );
}
