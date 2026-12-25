import { formatMetricValue } from "./format";
import type { BarChartMode, ChartModel, SemanticChartSeries } from "./chart-spec";
import type { ChartSeries, MetricUnit } from "./schemas";

export const MAX_CHART_SERIES = 8;

function clampSeries(series: ChartSeries[]): ChartSeries[] {
  return series.slice(0, MAX_CHART_SERIES);
}

function formatSummary(
  title: string,
  labels: string[],
  series: SemanticChartSeries[],
  unit: MetricUnit,
): string {
  if (labels.length === 0 || series.length === 0) {
    return `${title}: belum ada data untuk ditampilkan.`;
  }
  const firstSeries = series[0];
  const validValues = firstSeries.values.filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v),
  );
  if (validValues.length === 0) {
    return `${title}: ${labels.length} kategori tanpa nilai numerik.`;
  }
  const minVal = Math.min(...validValues);
  const maxVal = Math.max(...validValues);
  return `${title}: ${labels.length} kategori, ${series.length} seri, rentang ${firstSeries.name} ${formatMetricValue(minVal, unit)} sampai ${formatMetricValue(maxVal, unit)}.`;
}

export function buildBarChartModel(params: {
  title: string;
  categories: string[];
  series: ChartSeries[];
  unit: MetricUnit;
  mode?: BarChartMode;
}): ChartModel {
  const capped = clampSeries(params.series);
  const semanticSeries: SemanticChartSeries[] = capped.map((s) => ({
    name: s.name,
    values: s.values.map((v) => (Number.isFinite(v) ? v : null)),
    role: "actual",
  }));
  const tableColumns = ["Kategori", ...semanticSeries.map((s) => s.name)];
  const tableRows = params.categories.map((cat, idx) => [
    cat,
    ...semanticSeries.map((s) => {
      const val = s.values[idx];
      return typeof val === "number" ? formatMetricValue(val, params.unit) : "-";
    }),
  ]);

  return {
    kind: "bar",
    title: params.title,
    unit: params.unit,
    labels: params.categories,
    series: semanticSeries,
    barMode: params.mode ?? "grouped",
    summaryText: formatSummary(
      params.title,
      params.categories,
      semanticSeries,
      params.unit,
    ),
    tableColumns,
    tableRows,
  };
}

export function buildLineChartModel(params: {
  title: string;
  labels: string[];
  series: ChartSeries[];
  unit: MetricUnit;
  area?: boolean;
  targetSeries?: string;
  forecastStartIndex?: number;
}): ChartModel {
  const capped = clampSeries(params.series);
  const semanticSeries: SemanticChartSeries[] = capped.map((s, idx) => {
    const isTarget =
      Boolean(params.targetSeries && s.name === params.targetSeries) ||
      s.name.toLowerCase().includes("target");
    const isForecast =
      s.name.toLowerCase().includes("forecast") ||
      s.name.toLowerCase().includes("proyeksi");
    return {
      name: s.name,
      values: s.values.map((v) => (Number.isFinite(v) ? v : null)),
      role: isTarget ? "target" : isForecast ? "forecast" : "actual",
      dashed: isTarget || isForecast,
      area: Boolean(params.area && idx === 0 && !isTarget),
    };
  });

  const tableColumns = ["Periode", ...semanticSeries.map((s) => s.name)];
  const tableRows = params.labels.map((label, idx) => [
    label,
    ...semanticSeries.map((s) => {
      const val = s.values[idx];
      return typeof val === "number" ? formatMetricValue(val, params.unit) : "-";
    }),
  ]);

  return {
    kind: "line",
    title: params.title,
    unit: params.unit,
    labels: params.labels,
    series: semanticSeries,
    forecastStartIndex: params.forecastStartIndex,
    summaryText: formatSummary(
      params.title,
      params.labels,
      semanticSeries,
      params.unit,
    ),
    tableColumns,
    tableRows,
  };
}

export type VarianceBridgeStep = {
  label: string;
  kind: "baseline" | "positive" | "negative" | "total";
  delta: number;
  start: number;
  end: number;
};

export function buildVarianceBridgeModel(params: {
  title: string;
  steps: VarianceBridgeStep[];
  unit: MetricUnit;
}): ChartModel {
  const labels = params.steps.map((s) => s.label);
  const floatingRanges: Array<[number, number]> = params.steps.map((s) => [
    Math.min(s.start, s.end),
    Math.max(s.start, s.end),
  ]);
  const deltaDirections = params.steps.map((s) => s.kind);
  const tableColumns = ["Komponen", "Jenis", "Nilai / Delta", "Kumulatif"];
  const tableRows = params.steps.map((s) => [
    s.label,
    s.kind === "baseline"
      ? "Baseline"
      : s.kind === "total"
        ? "Aktual"
        : s.kind === "positive"
          ? "Naik"
          : "Turun",
    formatMetricValue(s.delta, params.unit),
    formatMetricValue(s.end, params.unit),
  ]);

  const first = params.steps[0];
  const last = params.steps[params.steps.length - 1];
  const summaryText =
    first && last
      ? `${params.title}: dari ${formatMetricValue(first.end, params.unit)} menjadi ${formatMetricValue(last.end, params.unit)} (${params.steps.length} langkah).`
      : `${params.title}: belum ada langkah varians.`;

  return {
    kind: "variance_bridge",
    title: params.title,
    unit: params.unit,
    labels,
    series: [
      {
        name: "Varians",
        values: params.steps.map((s) => s.delta),
        role: "delta",
      },
    ],
    floatingRanges,
    deltaDirections,
    summaryText,
    tableColumns,
    tableRows,
  };
}
