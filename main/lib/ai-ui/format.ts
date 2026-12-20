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
  badge: string;
  text: string;
  border: string;
  dot: string;
} {
  switch (tone) {
    case "positif":
      return {
        badge: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
        text: "text-emerald-700",
        border: "border-emerald-200/80",
        dot: "bg-emerald-500",
      };
    case "waspada":
      return {
        badge: "bg-amber-50 text-amber-700 border-amber-200/80",
        text: "text-amber-700",
        border: "border-amber-200/80",
        dot: "bg-amber-500",
      };
    case "bahaya":
      return {
        badge: "bg-rose-50 text-rose-700 border-rose-200/80",
        text: "text-rose-700",
        border: "border-rose-200/80",
        dot: "bg-rose-500",
      };
    default:
      return {
        badge: "bg-slate-100 text-slate-600 border-slate-200/80",
        text: "text-slate-600",
        border: "border-slate-200/80",
        dot: "bg-slate-400",
      };
  }
}
