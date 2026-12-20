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
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${tone.badge}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
            {differenceLabel}
          </span>
        ) : null
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-[#edf1f6] bg-[#f8fafc] p-3">
          <div className="text-[11px] font-normal text-[#646d7a]">
            {leftLabel}
          </div>
          <div className="mt-1 text-[18px] leading-[1.25] font-semibold tracking-[-0.015em] tabular-nums text-[#17191c]">
            {formatMetricValue(leftValue, unit)}
          </div>
        </div>

        <div className="rounded-xl border border-[#edf1f6] bg-[#f8fafc] p-3">
          <div className="text-[11px] font-normal text-[#646d7a]">
            {rightLabel}
          </div>
          <div className="mt-1 text-[18px] leading-[1.25] font-semibold tracking-[-0.015em] tabular-nums text-[#17191c]">
            {formatMetricValue(rightValue, unit)}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between rounded-xl border border-[#eef2f6] bg-white px-3 py-2 text-[12px]">
        <span className="font-normal text-[#646d7a]">Selisih (Kanan - Kiri)</span>
        <span
          className={`font-medium tabular-nums ${
            diff < 0
              ? "text-rose-700"
              : diff > 0
                ? "text-[#14704b]"
                : "text-[#17191c]"
          }`}
        >
          {diff > 0 ? "+" : ""}
          {formatMetricValue(diff, unit)}
        </span>
      </div>
    </WidgetCardShell>
  );
}
