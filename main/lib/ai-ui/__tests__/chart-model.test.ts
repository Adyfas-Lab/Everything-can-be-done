import { describe, expect, it } from "vitest";
import {
  buildBarChartModel,
  buildLineChartModel,
  buildVarianceBridgeModel,
} from "@/lib/ai-ui/chart-model";

describe("chart-model builders", () => {
  it("builds grouped/stacked/horizontal bar chart models with fallback tables", () => {
    const model = buildBarChartModel({
      title: "Penjualan per kategori",
      categories: ["Kaos", "Topi"],
      series: [
        { name: "Q1", values: [100000, 50000] },
        { name: "Q2", values: [120000, 45000] },
      ],
      unit: "rupiah",
      mode: "stacked",
    });

    expect(model.kind).toBe("bar");
    expect(model.barMode).toBe("stacked");
    expect(model.tableColumns).toEqual(["Kategori", "Q1", "Q2"]);
    expect(model.tableRows).toHaveLength(2);
    expect(model.summaryText).toContain("Penjualan per kategori");
  });

  it("marks target and forecast series as dashed in line models", () => {
    const model = buildLineChartModel({
      title: "Tren pendapatan",
      labels: ["Jan", "Feb", "Mar"],
      series: [
        { name: "Aktual", values: [100, 120, 130] },
        { name: "Target", values: [110, 115, 125] },
        { name: "Forecast", values: [100, 120, 140] },
      ],
      unit: "angka",
      area: true,
    });

    expect(model.series[0].area).toBe(true);
    expect(model.series[1].role).toBe("target");
    expect(model.series[1].dashed).toBe(true);
    expect(model.series[2].role).toBe("forecast");
    expect(model.series[2].dashed).toBe(true);
  });

  it("builds floating ranges for variance bridge steps", () => {
    const model = buildVarianceBridgeModel({
      title: "Jembatan varians",
      unit: "rupiah",
      steps: [
        { label: "Budget", kind: "baseline", delta: 1000, start: 0, end: 1000 },
        { label: "Volume", kind: "positive", delta: 200, start: 1000, end: 1200 },
        { label: "Diskon", kind: "negative", delta: -150, start: 1200, end: 1050 },
        { label: "Aktual", kind: "total", delta: 1050, start: 0, end: 1050 },
      ],
    });

    expect(model.kind).toBe("variance_bridge");
    expect(model.floatingRanges).toEqual([
      [0, 1000],
      [1000, 1200],
      [1050, 1200],
      [0, 1050],
    ]);
    expect(model.deltaDirections).toEqual(["baseline", "positive", "negative", "total"]);
  });
});
