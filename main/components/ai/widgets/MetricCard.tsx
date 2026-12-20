"use client";

import { formatMetricValue, getToneClasses } from "@/lib/ai-ui/format";
import type { MetricCardProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

export function MetricCard({
  title,
  value,
  unit,
  subtitle,
  status = "netral",
  statusLabel,
  subMetrics,
  loading,
  error,
}: MetricCardProps) {
  const tone = getToneClasses(status);
  const formatted = formatMetricValue(value, unit);

  return (
    <WidgetCardShell
      title={title}
      loading={loading}
      error={error}
      badge={
        statusLabel ? (
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${tone.text}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
            {statusLabel}
          </span>
        ) : null
      }
    >
      <div className="flex flex-col justify-between gap-3">
        <div>
          <div
            className={`text-2xl leading-tight font-semibold tracking-tight tabular-nums ${
              value < 0 ? "text-danger" : "text-ink"
            }`}
          >
            <span className="ledger-rule inline-block pb-1">{formatted}</span>
          </div>
          {subtitle && (
            <p className="mt-2 text-xs leading-relaxed font-normal text-ink-secondary">
              {subtitle}
            </p>
          )}
        </div>

        {subMetrics && subMetrics.length > 0 && (
          <div className="grid grid-cols-2 gap-2 border-t border-line pt-3">
            {subMetrics.map((item) => (
              <div
                key={item.label}
                className="rounded-lg bg-surface-sunken px-3 py-2"
              >
                <div className="truncate text-xs font-normal text-ink-secondary">
                  {item.label}
                </div>
                <div className="mt-0.5 truncate text-sm font-medium tabular-nums text-ink">
                  {formatMetricValue(item.value, item.unit)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </WidgetCardShell>
  );
}
