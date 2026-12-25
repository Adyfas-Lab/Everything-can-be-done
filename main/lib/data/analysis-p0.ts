import Decimal from "decimal.js";
import type { DataRow } from "./types";

export type ScorecardStatus = "on_track" | "watch" | "off_track";

export type ScorecardRow = {
  metric: string;
  actual: number;
  target: number | null;
  variance: number | null;
  achievement_pct: number | null;
  status: ScorecardStatus | "no_target";
};

export function computeScorecard(params: {
  rows: DataRow[];
  metricCol: string;
  actualCol: string;
  targetCol?: string;
  watchThresholdPct?: number;
  onTrackThresholdPct?: number;
}): { rows: ScorecardRow[]; onTrack: number; watch: number; offTrack: number } {
  const onTrackPct = params.onTrackThresholdPct ?? 95;
  const watchPct = params.watchThresholdPct ?? 80;

  let onTrack = 0;
  let watch = 0;
  let offTrack = 0;

  const result: ScorecardRow[] = params.rows.map((r) => {
    const metric = String(r[params.metricCol] ?? "-");
    const rawActual = r[params.actualCol];
    const actual =
      typeof rawActual === "number" && Number.isFinite(rawActual)
        ? new Decimal(rawActual)
        : new Decimal(0);

    const rawTarget = params.targetCol ? r[params.targetCol] : null;
    if (typeof rawTarget !== "number" || !Number.isFinite(rawTarget)) {
      return {
        metric,
        actual: actual.toDecimalPlaces(4).toNumber(),
        target: null,
        variance: null,
        achievement_pct: null,
        status: "no_target",
      };
    }

    const target = new Decimal(rawTarget);
    const variance = actual.minus(target);
    const achievement = target.isZero()
      ? null
      : actual.div(target.abs()).times(100);

    let status: ScorecardStatus = "on_track";
    if (achievement === null) {
      status = variance.gte(0) ? "on_track" : "off_track";
    } else if (achievement.gte(onTrackPct)) {
      status = "on_track";
    } else if (achievement.gte(watchPct)) {
      status = "watch";
    } else {
      status = "off_track";
    }

    if (status === "on_track") onTrack += 1;
    else if (status === "watch") watch += 1;
    else offTrack += 1;

    return {
      metric,
      actual: actual.toDecimalPlaces(4).toNumber(),
      target: target.toDecimalPlaces(4).toNumber(),
      variance: variance.toDecimalPlaces(4).toNumber(),
      achievement_pct: achievement ? achievement.toDecimalPlaces(2).toNumber() : null,
      status,
    };
  });

  return { rows: result, onTrack, watch, offTrack };
}

export type VarianceRow = {
  label: string;
  kind: "baseline" | "positive" | "negative" | "total";
  delta: number;
  start: number;
  end: number;
};

export function computeVarianceBridge(params: {
  rows: DataRow[];
  labelCol: string;
  baselineCol: string;
  actualCol: string;
  baselineLabel?: string;
  totalLabel?: string;
  maxDrivers?: number;
}): {
  steps: VarianceRow[];
  baselineTotal: number;
  actualTotal: number;
  netVariance: number;
} {
  let baselineSum = new Decimal(0);
  let actualSum = new Decimal(0);
  const driverDeltas: Array<{ label: string; delta: Decimal }> = [];

  for (const r of params.rows) {
    const label = String(r[params.labelCol] ?? "-");
    const b =
      typeof r[params.baselineCol] === "number" &&
      Number.isFinite(r[params.baselineCol] as number)
        ? new Decimal(r[params.baselineCol] as number)
        : new Decimal(0);
    const a =
      typeof r[params.actualCol] === "number" &&
      Number.isFinite(r[params.actualCol] as number)
        ? new Decimal(r[params.actualCol] as number)
        : new Decimal(0);
    baselineSum = baselineSum.plus(b);
    actualSum = actualSum.plus(a);
    const delta = a.minus(b);
    if (!delta.isZero()) {
      driverDeltas.push({ label, delta });
    }
  }

  const maxDrivers = Math.max(1, Math.min(20, params.maxDrivers ?? 8));
  driverDeltas.sort((x, y) => y.delta.abs().comparedTo(x.delta.abs()));

  const topDrivers = driverDeltas.slice(0, maxDrivers);
  const remainder = driverDeltas.slice(maxDrivers);
  if (remainder.length > 0) {
    const otherDelta = remainder.reduce(
      (acc, d) => acc.plus(d.delta),
      new Decimal(0),
    );
    if (!otherDelta.isZero()) {
      topDrivers.push({ label: "Lainnya", delta: otherDelta });
    }
  }

  const steps: VarianceRow[] = [
    {
      label: params.baselineLabel ?? "Baseline",
      kind: "baseline",
      delta: baselineSum.toDecimalPlaces(4).toNumber(),
      start: 0,
      end: baselineSum.toDecimalPlaces(4).toNumber(),
    },
  ];

  let running = baselineSum;
  for (const d of topDrivers) {
    const next = running.plus(d.delta);
    steps.push({
      label: d.label,
      kind: d.delta.gte(0) ? "positive" : "negative",
      delta: d.delta.toDecimalPlaces(4).toNumber(),
      start: running.toDecimalPlaces(4).toNumber(),
      end: next.toDecimalPlaces(4).toNumber(),
    });
    running = next;
  }

  steps.push({
    label: params.totalLabel ?? "Aktual",
    kind: "total",
    delta: actualSum.toDecimalPlaces(4).toNumber(),
    start: 0,
    end: actualSum.toDecimalPlaces(4).toNumber(),
  });

  return {
    steps,
    baselineTotal: baselineSum.toDecimalPlaces(4).toNumber(),
    actualTotal: actualSum.toDecimalPlaces(4).toNumber(),
    netVariance: actualSum.minus(baselineSum).toDecimalPlaces(4).toNumber(),
  };
}

export type ForecastRow = {
  period: string;
  actual: number | null;
  forecast: number;
  lower: number;
  upper: number;
  is_forecast: boolean;
};

export function computeTrendForecast(params: {
  rows: DataRow[];
  periodCol: string;
  valueCol: string;
  horizon: number;
  method?: "linear_trend" | "moving_average";
  windowSize?: number;
}): {
  rows: ForecastRow[];
  method: "linear_trend" | "moving_average";
  slope: number | null;
  residualStd: number;
} {
  const method = params.method ?? "linear_trend";
  const horizon = Math.max(1, Math.min(24, Math.floor(params.horizon)));
  const points: Array<{ period: string; y: Decimal }> = [];

  for (const r of params.rows) {
    const rawY = r[params.valueCol];
    if (typeof rawY !== "number" || !Number.isFinite(rawY)) continue;
    points.push({
      period: String(r[params.periodCol] ?? `P${points.length + 1}`),
      y: new Decimal(rawY),
    });
  }

  if (points.length < 2) {
    throw new Error("At least 2 numeric data points are required for forecasting.");
  }

  const n = points.length;
  let residualStd = new Decimal(0);
  let slopeOut: number | null = null;
  const output: ForecastRow[] = [];

  if (method === "moving_average") {
    const w = Math.max(2, Math.min(n, params.windowSize ?? Math.min(3, n)));
    const errors: Decimal[] = [];
    for (let i = 0; i < n; i += 1) {
      const start = Math.max(0, i - w);
      const slice = points.slice(start, i);
      const avg =
        slice.length === 0
          ? points[i].y
          : slice.reduce((acc, p) => acc.plus(p.y), new Decimal(0)).div(slice.length);
      if (slice.length > 0) errors.push(points[i].y.minus(avg));
      output.push({
        period: points[i].period,
        actual: points[i].y.toDecimalPlaces(4).toNumber(),
        forecast: avg.toDecimalPlaces(4).toNumber(),
        lower: avg.toDecimalPlaces(4).toNumber(),
        upper: avg.toDecimalPlaces(4).toNumber(),
        is_forecast: false,
      });
    }

    if (errors.length > 0) {
      const sqSum = errors.reduce((acc, e) => acc.plus(e.pow(2)), new Decimal(0));
      residualStd = sqSum.div(errors.length).sqrt();
    }

    const tail = points.slice(n - w);
    const tailAvg = tail
      .reduce((acc, p) => acc.plus(p.y), new Decimal(0))
      .div(tail.length);
    const band = residualStd.times(1.28);

    for (let h = 1; h <= horizon; h += 1) {
      output.push({
        period: `Forecast +${h}`,
        actual: null,
        forecast: tailAvg.toDecimalPlaces(4).toNumber(),
        lower: tailAvg.minus(band).toDecimalPlaces(4).toNumber(),
        upper: tailAvg.plus(band).toDecimalPlaces(4).toNumber(),
        is_forecast: true,
      });
    }
  } else {
    let sumX = new Decimal(0);
    let sumY = new Decimal(0);
    let sumXY = new Decimal(0);
    let sumX2 = new Decimal(0);

    for (let i = 0; i < n; i += 1) {
      const x = new Decimal(i);
      const y = points[i].y;
      sumX = sumX.plus(x);
      sumY = sumY.plus(y);
      sumXY = sumXY.plus(x.times(y));
      sumX2 = sumX2.plus(x.pow(2));
    }

    const nDec = new Decimal(n);
    const denom = nDec.times(sumX2).minus(sumX.pow(2));
    const slope = denom.isZero()
      ? new Decimal(0)
      : nDec.times(sumXY).minus(sumX.times(sumY)).div(denom);
    const intercept = sumY.minus(slope.times(sumX)).div(nDec);
    slopeOut = slope.toDecimalPlaces(4).toNumber();

    const sqErrors = points.reduce((acc, p, i) => {
      const pred = intercept.plus(slope.times(i));
      return acc.plus(p.y.minus(pred).pow(2));
    }, new Decimal(0));
    residualStd = n > 2 ? sqErrors.div(n - 2).sqrt() : new Decimal(0);
    const band = residualStd.times(1.28);

    for (let i = 0; i < n; i += 1) {
      const pred = intercept.plus(slope.times(i));
      output.push({
        period: points[i].period,
        actual: points[i].y.toDecimalPlaces(4).toNumber(),
        forecast: pred.toDecimalPlaces(4).toNumber(),
        lower: pred.minus(band).toDecimalPlaces(4).toNumber(),
        upper: pred.plus(band).toDecimalPlaces(4).toNumber(),
        is_forecast: false,
      });
    }

    for (let h = 1; h <= horizon; h += 1) {
      const x = n - 1 + h;
      const pred = intercept.plus(slope.times(x));
      output.push({
        period: `Forecast +${h}`,
        actual: null,
        forecast: pred.toDecimalPlaces(4).toNumber(),
        lower: pred.minus(band).toDecimalPlaces(4).toNumber(),
        upper: pred.plus(band).toDecimalPlaces(4).toNumber(),
        is_forecast: true,
      });
    }
  }

  return {
    rows: output,
    method,
    slope: slopeOut,
    residualStd: residualStd.toDecimalPlaces(4).toNumber(),
  };
}
