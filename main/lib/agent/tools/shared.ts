import { z } from "zod";
import type { ColumnMeta, DataRow, StructuredToolError } from "@/lib/data/types";
import { getDb } from "@/lib/db/client";
import { loadDatasetRows } from "@/lib/db/repositories/generic-datasets";
import type { RunSnapshot } from "../snapshot";
import { getRunContext } from "../trace";

export const WIDGET_TYPES = z.enum([
  "metric_card",
  "table",
  "bar_chart",
  "line_chart",
  "comparison",
  "finding_list",
  "insight",
  "action_proposal",
  "source_detail",
  "input_field",
  "kpi_scorecard",
  "pivot_table",
  "variance_bridge",
]);

export const WIDGET_SIZE = z.enum(["penuh", "setengah", "sepertiga"]);

export const WIDGET_MAPPING_SCHEMA = z
  .object({
    label: z.string().optional(),
    value: z.string().optional(),
    x: z.string().optional(),
    series: z.array(z.string()).optional(),
    columns: z.array(z.string()).optional(),
    detail: z.string().optional(),
    category: z.string().optional(),
    severity: z.string().optional(),
    left: z.string().optional(),
    right: z.string().optional(),
    leftLabel: z.string().optional(),
    rightLabel: z.string().optional(),
    summary: z.string().optional(),
    unit: z.enum(["rupiah", "persen", "angka"]).optional(),
  })
  .optional();

export function requireContext(): {
  workspaceId: string;
  threadId: string;
  runId: string;
  actorId: string;
  snapshot: RunSnapshot;
} {
  const ctx = getRunContext();
  if (!ctx?.workspaceId || !ctx.threadId || !ctx.snapshot) {
    throw new Error("Missing active run context or snapshot.");
  }
  return {
    workspaceId: ctx.workspaceId,
    threadId: ctx.threadId,
    runId: ctx.runId,
    actorId: ctx.userId ?? "",
    snapshot: ctx.snapshot,
  };
}

export async function ensureDatasetRows(
  snapshot: RunSnapshot,
  datasetId: string,
): Promise<DataRow[]> {
  const cached = snapshot.datasetRowsCache.get(datasetId);
  if (cached) return cached;
  const rows = await loadDatasetRows(getDb(), snapshot.workspaceId, datasetId);
  snapshot.datasetRowsCache.set(datasetId, rows);
  return rows;
}

export function summarizeDatasetRows(rows: DataRow[], max = 10): DataRow[] {
  return rows.slice(0, max);
}

export function buildCompactColumnList(columns: ColumnMeta[]) {
  return columns.map((c) => ({
    name: c.name,
    type: c.type,
    role: c.role,
    ...(c.unit ? { unit: c.unit } : {}),
    distinctCount: c.stats.distinctCount,
    nullCount: c.stats.nullCount,
    ...(c.stats.min !== undefined && c.stats.min !== null ? { min: c.stats.min } : {}),
    ...(c.stats.max !== undefined && c.stats.max !== null ? { max: c.stats.max } : {}),
    sample: c.stats.sample.slice(0, 5),
    confidence: c.confidence,
    ...(c.description ? { description: c.description } : {}),
  }));
}

export function validateWidgetMapping(
  snapshot: RunSnapshot,
  datasetId: string | undefined,
  mapping: Record<string, unknown> | undefined,
): StructuredToolError | null {
  if (!datasetId) return null;
  const ds = snapshot.datasets.get(datasetId);
  if (!ds) {
    return {
      ok: false,
      code: "DATASET_NOT_FOUND",
      field: datasetId,
      message: `Dataset "${datasetId}" not found in this thread.`,
    };
  }
  if (!mapping) return null;
  const colNames = new Set(ds.columns.map((c) => c.name));
  const singleKeys = ["label", "value", "x", "detail", "category", "severity", "left", "right"];
  for (const key of singleKeys) {
    const val = mapping[key];
    if (typeof val === "string" && !colNames.has(val)) {
      return {
        ok: false,
        code: "COLUMN_NOT_FOUND",
        field: val,
        message: `Mapping field "${key}" references missing column "${val}" in dataset "${ds.name}".`,
        suggestions: Array.from(colNames).slice(0, 5).map((c) => `use column ${c}`),
      };
    }
  }
  for (const arrKey of ["series", "columns"]) {
    const arr = mapping[arrKey];
    if (Array.isArray(arr)) {
      for (const col of arr) {
        if (typeof col === "string" && !colNames.has(col)) {
          return {
            ok: false,
            code: "COLUMN_NOT_FOUND",
            field: col,
            message: `Mapping field "${arrKey}" references missing column "${col}" in dataset "${ds.name}".`,
          };
        }
      }
    }
  }
  return null;
}

export function readStringArg(args: unknown, key: string): string {
  if (
    typeof args === "object" &&
    args !== null &&
    key in args &&
    typeof (args as Record<string, unknown>)[key] === "string"
  ) {
    return (args as Record<string, string>)[key];
  }
  return "";
}
