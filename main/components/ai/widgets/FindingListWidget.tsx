"use client";

import { formatMetricValue } from "@/lib/ai-ui/format";
import type { FindingItem, FindingListWidgetProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

function severityStyle(severity: FindingItem["severity"]): {
  badge: string;
  label: string;
} {
  switch (severity) {
    case "tinggi":
      return {
        badge: "border-rose-200 bg-rose-50 text-rose-700",
        label: "Prioritas Tinggi",
      };
    case "sedang":
      return {
        badge: "border-amber-200 bg-amber-50 text-amber-700",
        label: "Waspada",
      };
    case "rendah":
      return {
        badge: "border-blue-200 bg-blue-50 text-blue-700",
        label: "Perhatikan",
      };
    default:
      return {
        badge: "border-slate-200 bg-slate-100 text-slate-700",
        label: "Info",
      };
  }
}

export function FindingListWidget({
  title,
  subtitle,
  items,
  loading,
  error,
}: FindingListWidgetProps) {
  return (
    <WidgetCardShell
      title={title}
      subtitle={subtitle}
      loading={loading}
      error={error}
      empty={items.length === 0}
      emptyMessage="Tidak ada temuan masalah pada dataset ini."
      badge={
        items.length > 0 ? (
          <span className="rounded-full border border-[#e3e8f0] bg-[#f8fafc] px-2 py-0.5 text-[11px] font-medium text-[#596371]">
            {items.length} item
          </span>
        ) : null
      }
    >
      <ul className="space-y-2.5">
        {items.map((item) => {
          const sev = severityStyle(item.severity);
          return (
            <li
              key={item.id}
              className="rounded-xl border border-[#eef1f6] bg-[#fafbfd] p-3 transition hover:border-[#d5e0ef] hover:bg-white"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${sev.badge}`}
                  >
                    {item.category || sev.label}
                  </span>
                  <span className="truncate text-[12.5px] font-medium text-[#17191c]">
                    {item.label}
                  </span>
                </div>

                {typeof item.amount === "number" && (
                  <span
                    className={`shrink-0 text-[12px] font-medium tabular-nums ${
                      item.amount < 0 ? "text-rose-700" : "text-[#17191c]"
                    }`}
                  >
                    {formatMetricValue(item.amount, item.unit ?? "rupiah")}
                  </span>
                )}
              </div>

              <p className="mt-1.5 text-[12px] leading-[1.55] font-normal text-[#596371]">
                {item.detail}
              </p>
            </li>
          );
        })}
      </ul>
    </WidgetCardShell>
  );
}
