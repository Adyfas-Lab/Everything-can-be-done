import type { MetricUnit, SemanticTone } from "./schemas";

export function formatMetricValue(value: number, unit: MetricUnit): string {
  if (!Number.isFinite(value)) return "-";

  if (unit === "rupiah") {
    const absFormatted = Math.round(Math.abs(value)).toLocaleString("id-ID");
    return value < 0 ? `-Rp${absFormatted}` : `Rp${absFormatted}`;
  }

  if (unit === "persen") {
    const rounded = Number(value.toFixed(1));
    return `${rounded.toLocaleString("id-ID")}%`;
  }

  return Math.round(value).toLocaleString("id-ID");
}

export function formatCompactRupiah(value: number): string {
  if (!Number.isFinite(value)) return "-";
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) {
    return `${sign}Rp${(abs / 1_000_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp${(abs / 1_000_000).toFixed(1)}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp${Math.round(abs / 1_000)}rb`;
  }
  return `${sign}Rp${Math.round(abs)}`;
}

export function getToneClasses(tone: SemanticTone = "netral"): {
  text: string;
  dot: string;
  soft: string;
  border: string;
} {
  switch (tone) {
    case "positif":
      return {
        text: "text-positive",
        dot: "bg-positive",
        soft: "bg-positive-soft",
        border: "border-positive/20",
      };
    case "waspada":
      return {
        text: "text-warning",
        dot: "bg-warning",
        soft: "bg-warning-soft",
        border: "border-warning/20",
      };
    case "bahaya":
      return {
        text: "text-danger",
        dot: "bg-danger",
        soft: "bg-danger-soft",
        border: "border-danger/20",
      };
    default:
      return {
        text: "text-ink-secondary",
        dot: "bg-ink-muted",
        soft: "bg-surface-sunken",
        border: "border-line",
      };
  }
}

export const CHART_SERIES_COLORS = [
  "var(--accent)",
  "var(--chart-neutral)",
  "rgba(31, 29, 26, 0.28)",
  "rgba(31, 29, 26, 0.16)",
] as const;

export const CHART_NEGATIVE_COLOR = "var(--danger)";

export function getChartSeriesColor(index: number): string {
  return CHART_SERIES_COLORS[index % CHART_SERIES_COLORS.length];
}
