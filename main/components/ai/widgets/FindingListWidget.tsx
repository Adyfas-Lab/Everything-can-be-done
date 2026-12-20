"use client";

import { formatMetricValue } from "@/lib/ai-ui/format";
import type { FindingItem, FindingListWidgetProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

function severityStyle(severity: FindingItem["severity"]): {
  dot: string;
  label: string;
} {
  switch (severity) {
    case "tinggi":
      return {
        dot: "bg-danger",
        label: "Prioritas tinggi",
      };
    case "sedang":
      return {
        dot: "bg-warning",
        label: "Perlu perhatian",
      };
    case "rendah":
      return {
        dot: "bg-ink-muted",
        label: "Pantau",
      };
    default:
      return {
        dot: "bg-ink-muted",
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
          <span className="text-xs font-normal text-ink-muted">
            {items.length} temuan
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
              className="rounded-lg border border-line bg-surface-warm p-3.5 transition-colors hover:border-line-strong"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${sev.dot}`}
                  />
                  <span className="truncate text-sm font-medium text-ink">
                    {item.label}
                  </span>
                </div>

                {typeof item.amount === "number" && (
                  <span
                    className={`shrink-0 text-xs font-medium tabular-nums ${
                      item.amount < 0 ? "text-danger" : "text-ink"
                    }`}
                  >
                    {formatMetricValue(item.amount, item.unit ?? "rupiah")}
                  </span>
                )}
              </div>

              <div className="mt-1.5 text-xs font-normal text-ink-muted">
                {item.category || sev.label}
              </div>
              <p className="mt-1 text-xs leading-relaxed font-normal text-ink-secondary">
                {item.detail}
              </p>
            </li>
          );
        })}
      </ul>
    </WidgetCardShell>
  );
}
