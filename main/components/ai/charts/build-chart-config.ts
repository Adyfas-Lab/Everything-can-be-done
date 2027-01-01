import type { ChartConfiguration, ChartType } from "chart.js";
import type { ChartModel } from "@/lib/ai-ui/chart-spec";
import { formatCompactRupiah, formatMetricValue } from "@/lib/ai-ui/format";

export type ChartDataValue = number | [number, number] | null;

export type ChartThemePalette = {
  ink: string;
  inkSecondary: string;
  line: string;
  accent: string;
  positive: string;
  danger: string;
  neutral: string;
  series: string[];
};

export const DEFAULT_CHART_PALETTE: ChartThemePalette = {
  ink: "#17191C",
  inkSecondary: "#5B6571",
  line: "#E5E8ED",
  accent: "#4285F4",
  positive: "#18865B",
  danger: "#BE123C",
  neutral: "#CBDCF8",
  series: ["#4285F4", "#8FB4F5", "#5B6571", "#CBDCF8", "#18865B"],
};

function formatTickValue(raw: number | string, unit: ChartModel["unit"]): string {
  const num = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(num)) return String(raw);
  if (unit === "rupiah") return formatCompactRupiah(num);
  if (unit === "persen") return `${Number(num.toFixed(1)).toLocaleString("id-ID")}%`;
  return Math.round(num).toLocaleString("id-ID");
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.startsWith("#") && hex.length === 7 ? hex.slice(1) : "";
  if (!clean) return `rgba(66, 133, 244, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function buildChartConfiguration(
  model: ChartModel,
  options?: {
    palette?: ChartThemePalette;
    reducedMotion?: boolean;
    showLegend?: boolean;
  },
): ChartConfiguration<ChartType, ChartDataValue[]> {
  const palette = options?.palette ?? DEFAULT_CHART_PALETTE;
  const reducedMotion = Boolean(options?.reducedMotion);
  const showLegend = options?.showLegend ?? model.series.length > 1;
  const animationDuration = reducedMotion ? 0 : 250;

  if (model.kind === "variance_bridge") {
    const ranges = model.floatingRanges ?? [];
    const directions = model.deltaDirections ?? [];
    const colors = directions.map((dir) => {
      if (dir === "positive") return palette.positive;
      if (dir === "negative") return palette.danger;
      if (dir === "total") return palette.accent;
      return palette.neutral;
    });

    return {
      type: "bar",
      data: {
        labels: model.labels,
        datasets: [
          {
            label: "Varians",
            data: ranges,
            backgroundColor: colors,
            borderRadius: 4,
            borderSkipped: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: animationDuration },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label(ctx) {
                const rawVal = model.series[0]?.values[ctx.dataIndex];
                if (typeof rawVal !== "number") return "";
                const dir = directions[ctx.dataIndex];
                const prefix = dir === "positive" && rawVal > 0 ? "+" : "";
                return `${ctx.label}: ${prefix}${formatMetricValue(rawVal, model.unit)}`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: palette.inkSecondary, font: { size: 11 } },
          },
          y: {
            grid: { color: palette.line },
            ticks: {
              color: palette.inkSecondary,
              font: { size: 11 },
              callback: (value) => formatTickValue(value, model.unit),
            },
          },
        },
      },
    };
  }

  if (model.kind === "bar") {
    const mode = model.barMode ?? "grouped";
    const isHorizontal = mode === "horizontal";
    const isStacked = mode === "stacked";

    return {
      type: "bar",
      data: {
        labels: model.labels,
        datasets: model.series.map((s, idx) => {
          const baseColor = palette.series[idx % palette.series.length];
          return {
            label: s.name,
            data: s.values,
            backgroundColor: s.values.map((v) =>
              typeof v === "number" && v < 0 ? palette.danger : baseColor,
            ),
            borderRadius: 4,
            maxBarThickness: 36,
          };
        }),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: isHorizontal ? "y" : "x",
        animation: { duration: animationDuration },
        plugins: {
          legend: {
            display: showLegend,
            position: "top",
            align: "end",
            labels: {
              color: palette.inkSecondary,
              boxWidth: 10,
              boxHeight: 10,
              font: { size: 11 },
            },
          },
          tooltip: {
            mode: "index",
            intersect: false,
            callbacks: {
              label(ctx) {
                const raw = ctx.parsed[isHorizontal ? "x" : "y"];
                if (typeof raw !== "number") return `${ctx.dataset.label}: -`;
                return `${ctx.dataset.label}: ${formatMetricValue(raw, model.unit)}`;
              },
            },
          },
        },
        scales: {
          x: {
            stacked: isStacked,
            grid: { display: isHorizontal, color: palette.line },
            ticks: {
              color: palette.inkSecondary,
              font: { size: 11 },
              ...(isHorizontal
                ? { callback: (value: string | number) => formatTickValue(value, model.unit) }
                : {}),
            },
          },
          y: {
            stacked: isStacked,
            grid: { display: !isHorizontal, color: palette.line },
            ticks: {
              color: palette.inkSecondary,
              font: { size: 11 },
              ...(!isHorizontal
                ? { callback: (value: string | number) => formatTickValue(value, model.unit) }
                : {}),
            },
          },
        },
      },
    };
  }

  return {
    type: "line",
    data: {
      labels: model.labels,
      datasets: model.series.map((s, idx) => {
        const baseColor =
          s.role === "target"
            ? palette.inkSecondary
            : s.role === "forecast"
              ? palette.positive
              : palette.series[idx % palette.series.length];
        return {
          label: s.name,
          data: s.values,
          borderColor: baseColor,
          backgroundColor: s.area ? hexToRgba(baseColor, 0.14) : baseColor,
          borderWidth: 2,
          borderDash: s.dashed ? [5, 4] : undefined,
          fill: Boolean(s.area),
          tension: 0.25,
          pointRadius: 3,
          pointHoverRadius: 5,
          spanGaps: false,
        };
      }),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: animationDuration },
      plugins: {
        legend: {
          display: showLegend,
          position: "top",
          align: "end",
          labels: {
            color: palette.inkSecondary,
            boxWidth: 10,
            boxHeight: 10,
            font: { size: 11 },
          },
        },
        tooltip: {
          mode: "index",
          intersect: false,
          callbacks: {
            label(ctx) {
              const raw = ctx.parsed.y;
              if (typeof raw !== "number") return `${ctx.dataset.label}: -`;
              return `${ctx.dataset.label}: ${formatMetricValue(raw, model.unit)}`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: palette.inkSecondary, font: { size: 11 } },
        },
        y: {
          grid: { color: palette.line },
          ticks: {
            color: palette.inkSecondary,
            font: { size: 11 },
            callback: (value) => formatTickValue(value, model.unit),
          },
        },
      },
    },
  };
}
