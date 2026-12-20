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
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${tone.badge}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
            {statusLabel}
          </span>
        ) : null
      }
    >
      <div className="flex flex-col justify-between gap-2.5">
        <div>
          <div
            className={`text-[24px] leading-[1.2] font-semibold tracking-[-0.02em] tabular-nums ${
              value < 0 ? "text-rose-700" : "text-[#17191c]"
            }`}
          >
            {formatted}
          </div>
          {subtitle && (
            <p className="mt-1 text-[12px] leading-[1.5] font-normal text-[#646d7a]">
              {subtitle}
            </p>
          )}
        </div>

        {subMetrics && subMetrics.length > 0 && (
          <div className="grid grid-cols-2 gap-2 border-t border-[#f0f2f5] pt-3">
            {subMetrics.map((item) => (
              <div
                key={item.label}
                className="rounded-[10px] bg-[#f5f7fa] px-2.5 py-2"
              >
                <div className="truncate text-[11px] font-normal text-[#646d7a]">
                  {item.label}
                </div>
                <div className="mt-0.5 truncate text-[12.5px] font-medium tabular-nums text-[#17191c]">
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
