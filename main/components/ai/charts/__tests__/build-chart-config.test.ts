import { describe, expect, it } from "vitest";
import { buildChartConfiguration } from "@/components/ai/charts/build-chart-config";
import {
  buildBarChartModel,
  buildLineChartModel,
  buildVarianceBridgeModel,
} from "@/lib/ai-ui/chart-model";

describe("buildChartConfiguration", () => {
  it("maps bar mode and reduced motion cleanly without DOM", () => {
    const model = buildBarChartModel({
      title: "Perbandingan",
      categories: ["A", "B"],
      series: [
        { name: "S1", values: [10, 20] },
        { name: "S2", values: [5, -3] },
      ],
      unit: "angka",
      mode: "horizontal",
    });

    const config = buildChartConfiguration(model, { reducedMotion: true });
    expect(config.type).toBe("bar");
    expect((config.options as { indexAxis?: string }).indexAxis).toBe("y");
    expect((config.options as { animation?: { duration?: number } }).animation?.duration).toBe(0);
  });

  it("sets area fill and dashed styling on line charts", () => {
    const model = buildLineChartModel({
      title: "Tren",
      labels: ["Jan", "Feb"],
      series: [
        { name: "Aktual", values: [10, 20] },
        { name: "Target", values: [15, 18] },
      ],
      unit: "persen",
      area: true,
    });

    const config = buildChartConfiguration(model);
    expect(config.type).toBe("line");
    const ds = config.data.datasets as Array<{ fill?: boolean; borderDash?: number[] }>;
    expect(ds[0].fill).toBe(true);
    expect(ds[1].borderDash).toEqual([5, 4]);
  });

  it("builds floating bar config for variance bridge", () => {
    const model = buildVarianceBridgeModel({
      title: "Bridge",
      unit: "rupiah",
      steps: [
        { label: "Start", kind: "baseline", delta: 100, start: 0, end: 100 },
        { label: "Gain", kind: "positive", delta: 40, start: 100, end: 140 },
        { label: "End", kind: "total", delta: 140, start: 0, end: 140 },
      ],
    });
    const config = buildChartConfiguration(model);
    expect(config.type).toBe("bar");
    expect(config.data.datasets[0].data).toEqual([
      [0, 100],
      [100, 140],
      [0, 140],
    ]);
  });
});
