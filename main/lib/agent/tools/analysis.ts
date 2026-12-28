import { tool } from "@langchain/core/tools";
import { z } from "zod";
import {
  computeScorecard,
  computeTrendForecast,
  computeVarianceBridge,
} from "@/lib/data/analysis-p0";
import { profileTabularData } from "@/lib/data/profiler";
import type { DataRow, StructuredToolError } from "@/lib/data/types";
import { getDb } from "@/lib/db/client";
import { createGenericDataset } from "@/lib/db/repositories/generic-datasets";
import {
  toStructuredToolError,
  ensureDatasetRows,
  requireContext,
} from "./shared";

async function persistDerivedAnalysis(params: {
  baseName: string;
  columns: string[];
  rows: DataRow[];
  sourceDatasetId: string;
  method: string;
  parameters: Record<string, unknown>;
}) {
  const { workspaceId, threadId, actorId, snapshot } = requireContext();
  const sourceMeta = snapshot.datasets.get(params.sourceDatasetId);
  const profiled = profileTabularData(params.columns, params.rows);
  const safeName = params.baseName.trim().slice(0, 120) || "analysis_result";

  let maxVersion = 0;
  for (const ds of snapshot.datasets.values()) {
    if (ds.name === safeName && ds.version > maxVersion) maxVersion = ds.version;
  }

  const created = await createGenericDataset(getDb(), {
    workspaceId,
    threadId,
    name: safeName,
    kind: "derived",
    columns: profiled.columns,
    rows: profiled.rows,
    provenance: {
      analysisTool: params.method,
      parameters: params.parameters,
      parents: sourceMeta
        ? [{ threadId, datasetId: sourceMeta.id, version: sourceMeta.version }]
        : [],
    },
    contentHash: profiled.contentHash,
    createdByRole: "agent",
    createdByUserId: actorId || null,
    knownNextVersion: maxVersion + 1,
  });

  snapshot.datasets.set(created.id, created);
  snapshot.datasetRowsCache.set(created.id, profiled.rows);
  return created;
}

export const buildScorecardTool = tool(
  async ({
    dataset_id,
    metric_column,
    actual_column,
    target_column,
    on_track_threshold_pct,
    watch_threshold_pct,
    output_name,
  }) => {
    const { snapshot } = requireContext();
    const meta = snapshot.datasets.get(dataset_id);
    if (!meta) {
      return JSON.stringify({
        ok: false,
        code: "DATASET_NOT_FOUND",
        field: dataset_id,
        message: `Dataset "${dataset_id}" not found in this thread.`,
      } satisfies StructuredToolError);
    }
    const colSet = new Set(meta.columns.map((c) => c.name));
    for (const col of [metric_column, actual_column, target_column]) {
      if (col && !colSet.has(col)) {
        return JSON.stringify({
          ok: false,
          code: "COLUMN_NOT_FOUND",
          field: col,
          message: `Column "${col}" not found in dataset "${meta.name}".`,
        } satisfies StructuredToolError);
      }
    }

    const rows = await ensureDatasetRows(snapshot, dataset_id);
    const computed = computeScorecard({
      rows,
      metricCol: metric_column,
      actualCol: actual_column,
      targetCol: target_column,
      onTrackThresholdPct: on_track_threshold_pct,
      watchThresholdPct: watch_threshold_pct,
    });

    const outRows: DataRow[] = computed.rows.map((r) => ({ ...r }));
    const created = await persistDerivedAnalysis({
      baseName: output_name?.trim() || `${meta.name}_scorecard`,
      columns: ["metric", "actual", "target", "variance", "achievement_pct", "status"],
      rows: outRows,
      sourceDatasetId: dataset_id,
      method: "build_scorecard",
      parameters: {
        metric_column,
        actual_column,
        target_column: target_column ?? null,
        on_track_threshold_pct: on_track_threshold_pct ?? 95,
        watch_threshold_pct: watch_threshold_pct ?? 80,
      },
    });

    return JSON.stringify({
      ok: true,
      dataset_id: created.id,
      name: created.name,
      summary: {
        total_metrics: computed.rows.length,
        on_track: computed.onTrack,
        watch: computed.watch,
        off_track: computed.offTrack,
      },
      preview_rows: computed.rows.slice(0, 10),
    });
  },
  {
    name: "build_scorecard",
    description:
      "Compute deterministic KPI scorecard rows (actual, target, variance, achievement %, status) using Decimal arithmetic and persist a derived dataset.",
    schema: z.object({
      dataset_id: z.string().uuid(),
      metric_column: z.string().min(1),
      actual_column: z.string().min(1),
      target_column: z.string().min(1).optional(),
      on_track_threshold_pct: z.number().min(0).max(500).optional(),
      watch_threshold_pct: z.number().min(0).max(500).optional(),
      output_name: z.string().min(1).max(100).optional(),
    }),
  },
);

export const analyzeVarianceTool = tool(
  async ({
    dataset_id,
    label_column,
    baseline_column,
    actual_column,
    baseline_label,
    total_label,
    max_drivers,
    output_name,
  }) => {
    const { snapshot } = requireContext();
    const meta = snapshot.datasets.get(dataset_id);
    if (!meta) {
      return JSON.stringify({
        ok: false,
        code: "DATASET_NOT_FOUND",
        field: dataset_id,
        message: `Dataset "${dataset_id}" not found in this thread.`,
      } satisfies StructuredToolError);
    }
    const colSet = new Set(meta.columns.map((c) => c.name));
    for (const col of [label_column, baseline_column, actual_column]) {
      if (!colSet.has(col)) {
        return JSON.stringify({
          ok: false,
          code: "COLUMN_NOT_FOUND",
          field: col,
          message: `Column "${col}" not found in dataset "${meta.name}".`,
        } satisfies StructuredToolError);
      }
    }

    const rows = await ensureDatasetRows(snapshot, dataset_id);
    const bridge = computeVarianceBridge({
      rows,
      labelCol: label_column,
      baselineCol: baseline_column,
      actualCol: actual_column,
      baselineLabel: baseline_label,
      totalLabel: total_label,
      maxDrivers: max_drivers,
    });

    const outRows: DataRow[] = bridge.steps.map((s) => ({ ...s }));
    const created = await persistDerivedAnalysis({
      baseName: output_name?.trim() || `${meta.name}_variance`,
      columns: ["label", "kind", "delta", "start", "end"],
      rows: outRows,
      sourceDatasetId: dataset_id,
      method: "analyze_variance",
      parameters: {
        label_column,
        baseline_column,
        actual_column,
        max_drivers: max_drivers ?? 8,
        baseline_label,
        total_label,
      },
    });

    return JSON.stringify({
      ok: true,
      dataset_id: created.id,
      name: created.name,
      summary: {
        baseline_total: bridge.baselineTotal,
        actual_total: bridge.actualTotal,
        net_variance: bridge.netVariance,
        step_count: bridge.steps.length,
      },
      preview_rows: bridge.steps.slice(0, 12),
    });
  },
  {
    name: "analyze_variance",
    description:
      "Compute deterministic baseline-to-actual variance bridge steps using Decimal arithmetic and persist a derived dataset for variance_bridge widgets.",
    schema: z.object({
      dataset_id: z.string().uuid(),
      label_column: z.string().min(1),
      baseline_column: z.string().min(1),
      actual_column: z.string().min(1),
      baseline_label: z.string().max(60).optional(),
      total_label: z.string().max(60).optional(),
      max_drivers: z.number().int().min(1).max(20).optional(),
      output_name: z.string().min(1).max(100).optional(),
    }),
  },
);

export const forecastTrendTool = tool(
  async ({
    dataset_id,
    period_column,
    value_column,
    horizon,
    method,
    window_size,
    output_name,
  }) => {
    const { snapshot } = requireContext();
    const meta = snapshot.datasets.get(dataset_id);
    if (!meta) {
      return JSON.stringify({
        ok: false,
        code: "DATASET_NOT_FOUND",
        field: dataset_id,
        message: `Dataset "${dataset_id}" not found in this thread.`,
      } satisfies StructuredToolError);
    }
    const colSet = new Set(meta.columns.map((c) => c.name));
    for (const col of [period_column, value_column]) {
      if (!colSet.has(col)) {
        return JSON.stringify({
          ok: false,
          code: "COLUMN_NOT_FOUND",
          field: col,
          message: `Column "${col}" not found in dataset "${meta.name}".`,
        } satisfies StructuredToolError);
      }
    }

    const rows = await ensureDatasetRows(snapshot, dataset_id);
    let computed;
    try {
      computed = computeTrendForecast({
        rows,
        periodCol: period_column,
        valueCol: value_column,
        horizon,
        method,
        windowSize: window_size,
      });
    } catch (err) {
      return JSON.stringify({
        ok: false,
        code: "VALIDATION_ERROR",
        field: value_column,
        message: toStructuredToolError(err).message,
      } satisfies StructuredToolError);
    }

    const outRows: DataRow[] = computed.rows.map((r) => ({ ...r }));
    const created = await persistDerivedAnalysis({
      baseName: output_name?.trim() || `${meta.name}_forecast`,
      columns: ["period", "actual", "forecast", "lower", "upper", "is_forecast"],
      rows: outRows,
      sourceDatasetId: dataset_id,
      method: "forecast_trend",
      parameters: {
        period_column,
        value_column,
        horizon,
        method: computed.method,
        window_size: window_size ?? null,
      },
    });

    return JSON.stringify({
      ok: true,
      dataset_id: created.id,
      name: created.name,
      summary: {
        method: computed.method,
        horizon,
        slope: computed.slope,
        residual_std: computed.residualStd,
        total_rows: computed.rows.length,
      },
      preview_rows: computed.rows.slice(-Math.min(10, horizon + 3)),
    });
  },
  {
    name: "forecast_trend",
    description:
      "Compute deterministic time-series trend forecast (linear_trend or moving_average) with lower/upper uncertainty bands and persist a derived dataset.",
    schema: z.object({
      dataset_id: z.string().uuid(),
      period_column: z.string().min(1),
      value_column: z.string().min(1),
      horizon: z.number().int().min(1).max(24),
      method: z.enum(["linear_trend", "moving_average"]).optional(),
      window_size: z.number().int().min(2).max(12).optional(),
      output_name: z.string().min(1).max(100).optional(),
    }),
  },
);
