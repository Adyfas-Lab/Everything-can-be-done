"use client";

import { formatMetricValue, getToneClasses } from "@/lib/ai-ui/format";
import type {
  KpiScorecardWidgetProps,
  SemanticTone,
} from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

function statusMeta(status: "on_track" | "watch" | "off_track" | "no_target"): {
  label: string;
  tone: SemanticTone;
} {
  if (status === "on_track") return { label: "Tercapai", tone: "positif" };
  if (status === "watch") return { label: "Waspada", tone: "waspada" };
  if (status === "off_track") return { label: "Tertinggal", tone: "bahaya" };
  return { label: "Tanpa target", tone: "netral" };
}

export function KpiScorecardWidget({
  title,
  subtitle,
  items,
  unit = "angka",
  loading,
  error,
}: KpiScorecardWidgetProps) {
  return (
    <WidgetCardShell
      title={title}
      subtitle={subtitle}
      loading={loading}
      error={error}
      empty={items.length === 0}
      emptyMessage="Belum ada metrik KPI untuk ditampilkan."
      badge={
        <span className="text-xs font-normal text-ink-muted">
          {items.length} KPI
        </span>
      }
    >
      <div className="divide-y divide-line">
        {items.map((item, idx) => {
          const meta = statusMeta(item.status);
          const tone = getToneClasses(meta.tone);
          const itemUnit = item.unit ?? unit;
          const pct = item.achievementPct;

          return (
            <div
              key={`${item.metric}-${idx}`}
              className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-medium text-ink">
                    {item.metric}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${tone.border} ${tone.soft} ${tone.text}`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${tone.dot}`}
                      aria-hidden="true"
                    />
                    {meta.label}
                  </span>
                </div>
                <p className="text-xs text-ink-secondary tabular-nums">
                  {item.target !== null
                    ? `Target ${formatMetricValue(item.target, itemUnit)}`
                    : "Belum ada target"}
                  {item.variance !== null
                    ? ` · Selisih ${item.variance > 0 ? "+" : ""}${formatMetricValue(item.variance, itemUnit)}`
                    : ""}
                </p>
              </div>

              <div className="shrink-0 text-left sm:text-right">
                <p className="text-base font-semibold tabular-nums text-ink">
                  {formatMetricValue(item.actual, itemUnit)}
                </p>
                {pct !== null && (
                  <p className={`text-xs font-medium tabular-nums ${tone.text}`}>
                    {Number(pct.toFixed(1)).toLocaleString("id-ID")}% capaian
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </WidgetCardShell>
  );
}
