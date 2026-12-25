import { describe, expect, it } from "vitest";
import {
  computeScorecard,
  computeTrendForecast,
  computeVarianceBridge,
} from "@/lib/data/analysis-p0";

describe("P0 deterministic analysis engines", () => {
  it("computes scorecard achievement, variance, and status thresholds", () => {
    const res = computeScorecard({
      rows: [
        { metric: "Omzet", actual: 100, target: 100 },
        { metric: "Konversi", actual: 85, target: 100 },
        { metric: "Retensi", actual: 60, target: 100 },
        { metric: "Catatan", actual: 12, target: null },
      ],
      metricCol: "metric",
      actualCol: "actual",
      targetCol: "target",
    });

    expect(res.onTrack).toBe(1);
    expect(res.watch).toBe(1);
    expect(res.offTrack).toBe(1);
    expect(res.rows[0].status).toBe("on_track");
    expect(res.rows[1].variance).toBe(-15);
    expect(res.rows[3].status).toBe("no_target");
  });

  it("computes variance bridge conserving baseline + sum(deltas) === actual", () => {
    const res = computeVarianceBridge({
      rows: [
        { driver: "Produk A", budget: 100.1, actual: 120.2 },
        { driver: "Produk B", budget: 50.2, actual: 40.1 },
      ],
      labelCol: "driver",
      baselineCol: "budget",
      actualCol: "actual",
    });

    expect(res.baselineTotal).toBe(150.3);
    expect(res.actualTotal).toBe(160.3);
    expect(res.netVariance).toBe(10);
    expect(res.steps[0].kind).toBe("baseline");
    expect(res.steps[res.steps.length - 1].kind).toBe("total");
    expect(res.steps[res.steps.length - 1].end).toBe(160.3);
  });

  it("computes linear trend and moving average forecasts with bands", () => {
    const linear = computeTrendForecast({
      rows: [
        { period: "M1", val: 10 },
        { period: "M2", val: 20 },
        { period: "M3", val: 30 },
        { period: "M4", val: 40 },
      ],
      periodCol: "period",
      valueCol: "val",
      horizon: 2,
      method: "linear_trend",
    });

    expect(linear.slope).toBe(10);
    expect(linear.rows).toHaveLength(6);
    expect(linear.rows[4].forecast).toBe(50);
    expect(linear.rows[5].forecast).toBe(60);

    const ma = computeTrendForecast({
      rows: [
        { period: "M1", val: 10 },
        { period: "M2", val: 20 },
        { period: "M3", val: 30 },
      ],
      periodCol: "period",
      valueCol: "val",
      horizon: 1,
      method: "moving_average",
      windowSize: 2,
    });
    expect(ma.rows[3].forecast).toBe(25);
  });
});
