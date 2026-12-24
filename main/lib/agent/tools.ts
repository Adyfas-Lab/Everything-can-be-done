import { tool } from "@langchain/core/tools";
import { interrupt } from "@langchain/langgraph";
import { z } from "zod";
import { profileTabularData } from "@/lib/data/profiler";
import { executeQuerySpec, type DatasetBundle } from "@/lib/data/query-engine";
import {
  QuerySpecSchema,
  type ColumnMeta,
  type DataRow,
  type QuerySpec,
  type StructuredToolError,
} from "@/lib/data/types";
import { getDb } from "@/lib/db/client";
import { saveAnswerOnce } from "@/lib/db/repositories/answers";
import {
  copyDatasetSnapshotToThread,
  createGenericDataset,
  loadDatasetRows,
  loadDatasetsRowsByIds,
  updateDatasetColumns,
} from "@/lib/db/repositories/generic-datasets";
import { saveThreadRecipe } from "@/lib/db/repositories/recipes";
import {
  addComponentService,
  connectComponentsService,
  createCanvasService,
  deleteCanvasService,
  deleteComponentService,
  disconnectLinkService,
  moveComponentService,
  updateComponentService,
} from "@/lib/db/services/canvas";
import { log } from "@/lib/observability/log";
import {
  buildQueryCacheKey,
  setThreadQueryCacheEntry,
  type RunSnapshot,
} from "./snapshot";
import { emitAgentEvent, getRunContext, getRunSnapshot } from "./trace";

const WIDGET_TYPES = z.enum([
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
]);

const WIDGET_SIZE = z.enum(["penuh", "setengah", "sepertiga"]);

const WIDGET_MAPPING_SCHEMA = z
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

function requireContext(): {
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

async function ensureDatasetRows(
  snapshot: RunSnapshot,
  datasetId: string,
): Promise<DataRow[]> {
  const cached = snapshot.datasetRowsCache.get(datasetId);
  if (cached) return cached;
  const rows = await loadDatasetRows(getDb(), snapshot.workspaceId, datasetId);
  snapshot.datasetRowsCache.set(datasetId, rows);
  return rows;
}

function summarizeDatasetRows(rows: DataRow[], max = 10): DataRow[] {
  return rows.slice(0, max);
}

function buildCompactColumnList(columns: ColumnMeta[]) {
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

export const listDatasetsTool = tool(
  async () => {
    const { snapshot } = requireContext();
    const list = Array.from(snapshot.datasets.values()).map((ds) => ({
      id: ds.id,
      name: ds.name,
      kind: ds.kind,
      version: ds.version,
      row_count: ds.rowCount,
      columns: ds.columns.map((c) => ({
        name: c.name,
        type: c.type,
        role: c.role,
        ...(c.unit ? { unit: c.unit } : {}),
      })),
    }));
    return JSON.stringify({ ok: true, datasets: list });
  },
  {
    name: "list_datasets",
    description:
      "List datasets belonging to the current thread with names, column schemas, row counts, and versions.",
    schema: z.object({}),
  },
);

export const profileDatasetTool = tool(
  async ({ dataset_id }) => {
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
    return JSON.stringify({
      ok: true,
      dataset: {
        id: meta.id,
        name: meta.name,
        kind: meta.kind,
        version: meta.version,
        row_count: meta.rowCount,
        columns: buildCompactColumnList(meta.columns),
        provenance: meta.provenance,
      },
    });
  },
  {
    name: "profile_dataset",
    description:
      "Inspect column statistics, data types, inferred roles, units, samples, and data dictionary for a dataset.",
    schema: z.object({
      dataset_id: z.string().uuid(),
    }),
  },
);

export const sampleRowsTool = tool(
  async ({ dataset_id, limit, columns }) => {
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
    const rows = await ensureDatasetRows(snapshot, dataset_id);
    const take = Math.min(20, Math.max(1, limit ?? 5));
    const projected = rows.slice(0, take).map((r) => {
      if (!columns?.length) return r;
      const out: DataRow = {};
      for (const col of columns) {
        if (Object.prototype.hasOwnProperty.call(r, col)) out[col] = r[col];
      }
      return out;
    });
    return JSON.stringify({
      ok: true,
      dataset_id,
      total_rows: meta.rowCount,
      rows: projected,
    });
  },
  {
    name: "sample_rows",
    description:
      "Fetch a small sample of rows (up to 20) from a dataset with optional column projection.",
    schema: z.object({
      dataset_id: z.string().uuid(),
      limit: z.number().int().min(1).max(20).optional(),
      columns: z.array(z.string()).max(20).optional(),
    }),
  },
);

export const distinctValuesTool = tool(
  async ({ dataset_id, column, limit }) => {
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
    if (!meta.columns.some((c) => c.name === column)) {
      return JSON.stringify({
        ok: false,
        code: "COLUMN_NOT_FOUND",
        field: column,
        message: `Column "${column}" not found in dataset "${meta.name}".`,
        suggestions: meta.columns.slice(0, 5).map((c) => `use column ${c.name}`),
      } satisfies StructuredToolError);
    }
    const rows = await ensureDatasetRows(snapshot, dataset_id);
    const counts = new Map<string, number>();
    for (const r of rows) {
      const val = r[column];
      const key = val === null || val === undefined ? "(null)" : String(val);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const ranked = Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, Math.min(50, limit ?? 20));
    return JSON.stringify({
      ok: true,
      dataset_id,
      column,
      distinct_count: counts.size,
      values: ranked,
    });
  },
  {
    name: "distinct_values",
    description:
      "Return distinct values and their frequencies for a single column in a dataset.",
    schema: z.object({
      dataset_id: z.string().uuid(),
      column: z.string().min(1),
      limit: z.number().int().min(1).max(50).optional(),
    }),
  },
);

export const createDatasetTool = tool(
  async ({ name, columns, rows }) => {
    const { workspaceId, threadId, actorId, snapshot } = requireContext();
    const profiled = profileTabularData(columns, rows);
    const safeName = name.trim().slice(0, 120) || "dataset";
    let maxVersion = 0;
    for (const ds of snapshot.datasets.values()) {
      if (ds.name === safeName && ds.version > maxVersion) maxVersion = ds.version;
    }
    const created = await createGenericDataset(getDb(), {
      workspaceId,
      threadId,
      name: safeName,
      kind: "raw",
      columns: profiled.columns,
      rows: profiled.rows,
      provenance: { sourceName: safeName },
      contentHash: profiled.contentHash,
      createdByRole: "user",
      createdByUserId: actorId || null,
      knownNextVersion: maxVersion + 1,
    });
    snapshot.datasets.set(created.id, created);
    snapshot.datasetRowsCache.set(created.id, profiled.rows);
    return JSON.stringify({
      ok: true,
      dataset_id: created.id,
      name: created.name,
      version: created.version,
      row_count: created.rowCount,
      columns: buildCompactColumnList(created.columns),
    });
  },
  {
    name: "create_dataset",
    description:
      "Create a small raw lookup or reference dataset in the current thread from user-supplied structured values (e.g. cost mapping table or parameters provided in chat).",
    schema: z.object({
      name: z.string().min(1).max(120),
      columns: z.array(z.string().min(1)).min(1).max(20),
      rows: z.array(z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))).min(1).max(500),
    }),
  },
);

async function executeAndPersistQuery(params: {
  spec: QuerySpec;
  resultName: string;
  recipeId?: string;
}) {
  const { workspaceId, threadId, actorId, snapshot } = requireContext();
  const referencedIds = [
    params.spec.source,
    ...(params.spec.joins?.map((j) => j.with) ?? []),
  ];
  const uniqueIds = Array.from(new Set(referencedIds));

  for (const id of uniqueIds) {
    if (!snapshot.datasets.has(id)) {
      return {
        ok: false as const,
        code: "DATASET_NOT_FOUND" as const,
        field: id,
        message: `Dataset "${id}" not found in this thread.`,
        suggestions: Array.from(snapshot.datasets.keys())
          .slice(0, 5)
          .map((d) => `use dataset ${d}`),
      };
    }
  }

  const cacheKey = buildQueryCacheKey(snapshot, params.spec);
  let execResult = snapshot.queryCache.get(cacheKey);
  let cacheHit = true;

  if (!execResult) {
    cacheHit = false;
    const missingRowIds = uniqueIds.filter((id) => !snapshot.datasetRowsCache.has(id));
    if (missingRowIds.length > 0) {
      const loaded = await loadDatasetsRowsByIds(getDb(), workspaceId, missingRowIds);
      for (const [id, rows] of loaded.entries()) {
        snapshot.datasetRowsCache.set(id, rows);
      }
    }

    const bundles: Record<string, DatasetBundle> = {};
    for (const id of uniqueIds) {
      const meta = snapshot.datasets.get(id)!;
      bundles[id] = {
        id: meta.id,
        name: meta.name,
        columns: meta.columns,
        rows: snapshot.datasetRowsCache.get(id) ?? [],
      };
    }

    execResult = executeQuerySpec(params.spec, bundles);
    if (execResult.ok) {
      setThreadQueryCacheEntry(snapshot.queryCache, cacheKey, execResult);
    }
  }

  if (!execResult.ok) {
    return execResult;
  }

  const safeName = params.resultName.trim().slice(0, 120) || "dataset";
  let maxVersion = 0;
  for (const ds of snapshot.datasets.values()) {
    if (ds.name === safeName && ds.version > maxVersion) maxVersion = ds.version;
  }

  const derived = await createGenericDataset(getDb(), {
    workspaceId,
    threadId,
    name: safeName,
    kind: "derived",
    columns: execResult.columns,
    rows: execResult.rows,
    provenance: {
      query: params.spec,
      ...(params.recipeId ? { recipeId: params.recipeId } : {}),
      parents: uniqueIds.map((id) => {
        const meta = snapshot.datasets.get(id)!;
        return { threadId, datasetId: id, version: meta.version };
      }),
    },
    contentHash: execResult.contentHash,
    createdByRole: "agent",
    createdByUserId: actorId || null,
    knownNextVersion: maxVersion + 1,
  });

  snapshot.datasets.set(derived.id, derived);
  snapshot.datasetRowsCache.set(derived.id, execResult.rows);

  return {
    ok: true as const,
    dataset_id: derived.id,
    name: derived.name,
    version: derived.version,
    row_count: derived.rowCount,
    columns: derived.columns.map((c) => ({
      name: c.name,
      type: c.type,
      role: c.role,
      ...(c.unit ? { unit: c.unit } : {}),
    })),
    preview_rows: summarizeDatasetRows(execResult.rows, 10),
    invariants: execResult.invariants,
    cache_hit: cacheHit,
    duration_ms: execResult.durationMs,
  };
}

export const runQueryTool = tool(
  async ({ spec, output_name }) => {
    const res = await executeAndPersistQuery({
      spec,
      resultName: output_name?.trim() || `query_${Date.now().toString(36)}`,
    });
    return JSON.stringify(res);
  },
  {
    name: "run_query",
    description:
      "Validate and execute a declarative QuerySpec (joins, where, derive, groupBy, metrics, having, sort, limit) using Decimal arithmetic. Stores a derived dataset in the current thread and returns dataset_id plus a compact preview.",
    schema: z.object({
      spec: QuerySpecSchema,
      output_name: z.string().min(1).max(100).optional(),
    }),
  },
);

export const listRecipesTool = tool(
  async () => {
    const { snapshot } = requireContext();
    const list = Array.from(snapshot.recipes.values()).map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      version: r.version,
      output_columns: r.outputColumns,
      spec: r.spec,
    }));
    return JSON.stringify({ ok: true, recipes: list });
  },
  {
    name: "list_recipes",
    description: "List reusable calculation recipes saved in the current thread.",
    schema: z.object({}),
  },
);

export const saveRecipeTool = tool(
  async ({ name, description, spec, output_columns, overwrite }) => {
    const { workspaceId, threadId, snapshot } = requireContext();
    const existing = Array.from(snapshot.recipes.values()).find(
      (r) => r.name.toLowerCase() === name.trim().toLowerCase(),
    );
    if (existing && overwrite) {
      const approvalKey = `overwrite_recipe:${existing.name.toLowerCase()}`;
      if (!snapshot.approvedTargets.has(approvalKey)) {
        return JSON.stringify({
          ok: false,
          code: "APPROVAL_REQUIRED",
          field: existing.name,
          message: `Overwriting recipe "${existing.name}" requires user approval via request_decision(kind="approval").`,
        } satisfies StructuredToolError);
      }
      snapshot.approvedTargets.delete(approvalKey);
    }
    const saved = await saveThreadRecipe(getDb(), {
      workspaceId,
      threadId,
      name,
      description,
      spec,
      outputColumns: output_columns ?? [],
      createdBy: "agent",
    });
    snapshot.recipes.set(saved.id, saved);
    return JSON.stringify({
      ok: true,
      recipe_id: saved.id,
      name: saved.name,
      version: saved.version,
    });
  },
  {
    name: "save_recipe",
    description:
      "Save a named QuerySpec calculation recipe inside the current thread so it can be reused in follow-up turns.",
    schema: z.object({
      name: z.string().min(1).max(120),
      description: z.string().min(1).max(500),
      spec: QuerySpecSchema,
      output_columns: z.array(z.string()).optional(),
      overwrite: z.boolean().optional(),
    }),
  },
);

export const useRecipeTool = tool(
  async ({ recipe_id, source_dataset_id, output_name }) => {
    const { snapshot } = requireContext();
    const recipe = snapshot.recipes.get(recipe_id);
    if (!recipe) {
      return JSON.stringify({
        ok: false,
        code: "RECIPE_NOT_FOUND",
        field: recipe_id,
        message: `Recipe "${recipe_id}" not found in this thread.`,
      } satisfies StructuredToolError);
    }
    const spec: QuerySpec = source_dataset_id
      ? { ...recipe.spec, source: source_dataset_id }
      : recipe.spec;
    const res = await executeAndPersistQuery({
      spec,
      resultName: output_name?.trim() || `${recipe.name}_result`,
      recipeId: recipe.id,
    });
    return JSON.stringify(res);
  },
  {
    name: "use_recipe",
    description:
      "Execute a saved recipe from the current thread, optionally overriding its source dataset.",
    schema: z.object({
      recipe_id: z.string().uuid(),
      source_dataset_id: z.string().uuid().optional(),
      output_name: z.string().min(1).max(100).optional(),
    }),
  },
);

export const updateDataDictionaryTool = tool(
  async ({ dataset_id, updates }) => {
    const { workspaceId, threadId, snapshot } = requireContext();
    const meta = snapshot.datasets.get(dataset_id);
    if (!meta) {
      return JSON.stringify({
        ok: false,
        code: "DATASET_NOT_FOUND",
        field: dataset_id,
        message: `Dataset "${dataset_id}" not found in this thread.`,
      } satisfies StructuredToolError);
    }
    const updateMap = new Map(updates.map((u) => [u.column, u]));
    const nextColumns = meta.columns.map((col) => {
      const patch = updateMap.get(col.name);
      if (!patch) return col;
      // Preserve explicit user corrections over agent guesses.
      if (col.userOverride) return col;
      return {
        ...col,
        ...(patch.role ? { role: patch.role } : {}),
        ...(patch.unit !== undefined ? { unit: patch.unit } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.confidence !== undefined ? { confidence: patch.confidence } : {}),
      };
    });
    const updated = await updateDatasetColumns(
      getDb(),
      workspaceId,
      threadId,
      dataset_id,
      nextColumns,
    );
    if (!updated) {
      return JSON.stringify({
        ok: false,
        code: "DATASET_NOT_FOUND",
        field: dataset_id,
        message: `Dataset "${dataset_id}" could not be updated.`,
      } satisfies StructuredToolError);
    }
    snapshot.datasets.set(updated.id, updated);
    return JSON.stringify({
      ok: true,
      dataset_id: updated.id,
      columns: buildCompactColumnList(updated.columns),
    });
  },
  {
    name: "update_data_dictionary",
    description:
      "Update inferred column roles, units, or descriptions in a dataset's data dictionary. Existing user overrides are preserved.",
    schema: z.object({
      dataset_id: z.string().uuid(),
      updates: z
        .array(
          z.object({
            column: z.string().min(1),
            role: z
              .enum(["identifier", "dimension", "measure", "time", "status", "cost", "unknown"])
              .optional(),
            unit: z.string().max(32).optional(),
            description: z.string().max(300).optional(),
            confidence: z.number().min(0).max(1).optional(),
          }),
        )
        .min(1),
    }),
  },
);

export const copyDatasetSnapshotTool = tool(
  async ({ source_thread_id, source_dataset_id }) => {
    const { workspaceId, threadId, actorId, snapshot } = requireContext();
    const copied = await getDb().transaction((tx) =>
      copyDatasetSnapshotToThread(tx, {
        workspaceId,
        sourceThreadId: source_thread_id,
        sourceDatasetId: source_dataset_id,
        targetThreadId: threadId,
        createdByUserId: actorId || null,
      }),
    );
    if (!copied) {
      return JSON.stringify({
        ok: false,
        code: "DATASET_NOT_FOUND",
        field: source_dataset_id,
        message: `Source dataset "${source_dataset_id}" not found in thread "${source_thread_id}".`,
      } satisfies StructuredToolError);
    }
    snapshot.datasets.set(copied.dataset.id, copied.dataset);
    return JSON.stringify({
      ok: true,
      dataset_id: copied.dataset.id,
      name: copied.dataset.name,
      version: copied.dataset.version,
      deduped: copied.deduped,
      provenance: copied.dataset.provenance,
    });
  },
  {
    name: "copy_dataset_snapshot",
    description:
      "Copy an immutable snapshot of a dataset from another thread in the same workspace into the current thread with recorded provenance.",
    schema: z.object({
      source_thread_id: z.string().uuid(),
      source_dataset_id: z.string().uuid(),
    }),
  },
);

export const listCanvasesTool = tool(
  async () => {
    const { snapshot } = requireContext();
    const frames = Array.from(snapshot.canvases.values()).map((f) => ({
      id: f.id,
      name: f.name,
      description: f.description,
      position: f.position,
      widgets: Array.from(snapshot.components.values())
        .filter((c) => c.canvasId === f.id)
        .sort((a, b) => a.position - b.position)
        .map((c) => ({
          id: c.id,
          type: c.componentType,
          title: c.title,
          dataset_id: c.datasetId,
          mapping: c.mapping,
          size: c.size,
          position: c.position,
        })),
    }));
    return JSON.stringify({ ok: true, canvases: frames });
  },
  {
    name: "list_canvases",
    description: "List workspace canvas frames and their widgets.",
    schema: z.object({}),
  },
);

export const createCanvasTool = tool(
  async ({ name, description }) => {
    const { workspaceId, threadId, actorId, snapshot } = requireContext();
    const created = await createCanvasService({
      workspaceId,
      threadId,
      actorId,
      nama: name,
      deskripsi: description ?? null,
    });
    snapshot.canvases.set(created.id, {
      id: created.id,
      name: created.nama,
      description: created.deskripsi,
      position: created.urutan,
    });
    emitAgentEvent({
      event: "canvas_updated",
      data: {
        op: "canvas_created",
        canvas_id: created.id,
        canvas: {
          id: created.id,
          name: created.nama,
          description: created.deskripsi,
          position: created.urutan,
        },
      },
    });
    return JSON.stringify({ ok: true, canvas: created });
  },
  {
    name: "create_canvas",
    description: "Create a new canvas frame in the workspace.",
    schema: z.object({
      name: z.string().min(1).max(80),
      description: z.string().max(300).optional(),
    }),
  },
);

export const deleteCanvasTool = tool(
  async ({ canvas_id }) => {
    const { workspaceId, actorId, snapshot } = requireContext();
    const approvalKey = `delete_canvas:${canvas_id}`;
    if (!snapshot.approvedTargets.has(approvalKey)) {
      return JSON.stringify({
        ok: false,
        code: "APPROVAL_REQUIRED",
        field: canvas_id,
        message: `Deleting canvas "${canvas_id}" requires explicit approval via request_decision(kind="approval", target="${approvalKey}").`,
      } satisfies StructuredToolError);
    }
    snapshot.approvedTargets.delete(approvalKey);
    const res = await deleteCanvasService({
      workspaceId,
      actorId,
      canvasId: canvas_id,
    });
    snapshot.canvases.delete(canvas_id);
    for (const [compId, comp] of snapshot.components.entries()) {
      if (comp.canvasId === canvas_id) snapshot.components.delete(compId);
    }
    emitAgentEvent({
      event: "canvas_updated",
      data: {
        op: "canvas_deleted",
        deleted_id: canvas_id,
      },
    });
    return JSON.stringify({ ok: true, ...res });
  },
  {
    name: "delete_canvas",
    description:
      "Delete a canvas frame and its widgets. Requires prior user approval via request_decision(kind='approval').",
    schema: z.object({
      canvas_id: z.string().uuid(),
    }),
  },
);

function validateWidgetMapping(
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

export const createWidgetTool = tool(
  async ({ canvas_id, type, title, dataset_id, mapping, props, size, after_id }) => {
    const { workspaceId, actorId, runId, snapshot } = requireContext();
    const mappingErr = validateWidgetMapping(
      snapshot,
      dataset_id,
      mapping as Record<string, unknown> | undefined,
    );
    if (mappingErr) return JSON.stringify(mappingErr);

    const dsMeta = dataset_id ? snapshot.datasets.get(dataset_id) : undefined;
    const created = await addComponentService({
      workspaceId,
      actorId,
      runId,
      canvasId: canvas_id,
      tipe: type,
      judul: title,
      datasetId: dataset_id ?? null,
      datasetVersion: dsMeta?.version ?? null,
      mapping: (mapping as Record<string, unknown>) ?? {},
      provenance: dsMeta ? { datasetName: dsMeta.name, version: dsMeta.version } : {},
      props: props ?? {},
      ukuran: size,
      setelahId: after_id ?? null,
    });

    snapshot.components.set(created.id, {
      id: created.id,
      canvasId: created.canvas_id,
      componentType: created.tipe,
      title: created.judul,
      datasetId: created.dataset_id,
      datasetVersion: created.dataset_version,
      mapping: created.mapping,
      props: created.props,
      inputValue: null,
      position: created.urutan,
      size: created.ukuran,
    });

    emitAgentEvent({
      event: "canvas_updated",
      data: {
        op: "widget_created",
        canvas_id: created.canvas_id,
        widget: created,
      },
    });
    return JSON.stringify({ ok: true, widget: created });
  },
  {
    name: "create_widget",
    description:
      "Add a widget to a canvas frame bound to a raw or derived dataset_id with column mapping.",
    schema: z.object({
      canvas_id: z.string().uuid(),
      type: WIDGET_TYPES,
      title: z.string().min(1).max(120),
      dataset_id: z.string().uuid().optional(),
      mapping: WIDGET_MAPPING_SCHEMA,
      props: z.record(z.string(), z.unknown()).optional(),
      size: WIDGET_SIZE.optional(),
      after_id: z.string().uuid().nullable().optional(),
    }),
  },
);

export const updateWidgetTool = tool(
  async ({ widget_id, title, dataset_id, mapping, props, size, type }) => {
    const { workspaceId, actorId, runId, snapshot } = requireContext();
    const mappingErr = validateWidgetMapping(
      snapshot,
      dataset_id,
      mapping as Record<string, unknown> | undefined,
    );
    if (mappingErr) return JSON.stringify(mappingErr);

    const dsMeta = dataset_id ? snapshot.datasets.get(dataset_id) : undefined;
    const updated = await updateComponentService({
      workspaceId,
      actorId,
      runId,
      komponenId: widget_id,
      patch: {
        ...(title !== undefined ? { judul: title } : {}),
        ...(dataset_id !== undefined
          ? { datasetId: dataset_id, datasetVersion: dsMeta?.version ?? null }
          : {}),
        ...(mapping !== undefined ? { mapping: mapping as Record<string, unknown> } : {}),
        ...(props !== undefined ? { props } : {}),
        ...(size !== undefined ? { ukuran: size } : {}),
        ...(type !== undefined ? { tipe: type } : {}),
      },
    });

    const existing = snapshot.components.get(widget_id);
    snapshot.components.set(widget_id, {
      id: updated.id,
      canvasId: updated.canvas_id,
      componentType: updated.tipe,
      title: updated.judul,
      datasetId: updated.dataset_id,
      datasetVersion: updated.dataset_version,
      mapping: updated.mapping,
      props: updated.props,
      inputValue: existing?.inputValue ?? null,
      position: updated.urutan,
      size: updated.ukuran,
    });

    emitAgentEvent({
      event: "canvas_updated",
      data: {
        op: "widget_updated",
        canvas_id: updated.canvas_id,
        widget: updated,
      },
    });
    return JSON.stringify({ ok: true, widget: updated });
  },
  {
    name: "update_widget",
    description: "Update a widget's title, dataset binding, column mapping, props, or size.",
    schema: z.object({
      widget_id: z.string().uuid(),
      title: z.string().min(1).max(120).optional(),
      dataset_id: z.string().uuid().optional(),
      mapping: WIDGET_MAPPING_SCHEMA,
      props: z.record(z.string(), z.unknown()).optional(),
      size: WIDGET_SIZE.optional(),
      type: WIDGET_TYPES.optional(),
    }),
  },
);

export const deleteWidgetTool = tool(
  async ({ widget_id }) => {
    const { workspaceId, actorId, snapshot } = requireContext();
    const res = await deleteComponentService({
      workspaceId,
      actorId,
      komponenId: widget_id,
    });
    snapshot.components.delete(widget_id);
    for (const lid of res.removed_link_ids) {
      snapshot.links.delete(lid);
    }
    emitAgentEvent({
      event: "canvas_updated",
      data: {
        op: "widget_deleted",
        deleted_id: widget_id,
        removed_link_ids: res.removed_link_ids,
      },
    });
    return JSON.stringify({ ok: true, ...res });
  },
  {
    name: "delete_widget",
    description: "Remove a widget and any links connected to it.",
    schema: z.object({
      widget_id: z.string().uuid(),
    }),
  },
);

export const moveWidgetTool = tool(
  async ({ widget_id, after_id, to_position }) => {
    const { workspaceId, actorId, snapshot } = requireContext();
    const res = await moveComponentService({
      workspaceId,
      actorId,
      komponenId: widget_id,
      setelahId: after_id,
      keUrutan: to_position,
    });
    const comp = snapshot.components.get(widget_id);
    if (comp) comp.position = res.urutan;
    emitAgentEvent({
      event: "canvas_updated",
      data: {
        op: "widget_moved",
        canvas_id: res.canvas_id,
        widget: { id: widget_id, position: res.urutan },
      },
    });
    return JSON.stringify({ ok: true, ...res });
  },
  {
    name: "move_widget",
    description: "Reorder a widget within its canvas frame.",
    schema: z.object({
      widget_id: z.string().uuid(),
      after_id: z.string().uuid().nullable().optional(),
      to_position: z.number().int().min(0).optional(),
    }),
  },
);

export const linkCanvasesTool = tool(
  async ({ source_widget_id, source_port, target_widget_id, target_port }) => {
    const { workspaceId, actorId, snapshot } = requireContext();
    const created = await connectComponentsService({
      workspaceId,
      actorId,
      sumberKomponenId: source_widget_id,
      sumberPort: source_port,
      targetKomponenId: target_widget_id,
      targetPort: target_port,
    });
    snapshot.links.set(created.id, {
      id: created.id,
      sourceComponentId: created.sumber_komponen_id,
      sourcePort: created.sumber_port,
      targetComponentId: created.target_komponen_id,
      targetPort: created.target_port,
    });
    emitAgentEvent({
      event: "canvas_updated",
      data: {
        op: "link_created",
        link: created,
      },
    });
    return JSON.stringify({ ok: true, link: created });
  },
  {
    name: "link_canvases",
    description: "Connect an input_field output port to a compatible target widget input port.",
    schema: z.object({
      source_widget_id: z.string().uuid(),
      source_port: z.string().min(1),
      target_widget_id: z.string().uuid(),
      target_port: z.string().min(1),
    }),
  },
);

export const unlinkCanvasesTool = tool(
  async ({ link_id }) => {
    const { workspaceId, actorId, snapshot } = requireContext();
    const res = await disconnectLinkService({
      workspaceId,
      actorId,
      linkId: link_id,
    });
    snapshot.links.delete(link_id);
    emitAgentEvent({
      event: "canvas_updated",
      data: {
        op: "link_deleted",
        deleted_id: link_id,
      },
    });
    return JSON.stringify({ ok: true, ...res });
  },
  {
    name: "unlink_canvases",
    description: "Remove a link between two widgets.",
    schema: z.object({
      link_id: z.string().uuid(),
    }),
  },
);

export const updatePlanTool = tool(
  async ({ steps }) => {
    return JSON.stringify({
      ok: true,
      steps: steps.map((s) => ({
        id: s.id,
        judul: s.title,
        status: s.status,
      })),
    });
  },
  {
    name: "update_plan",
    description:
      "Update the UI plan tab checklist. Always batch update_plan with other tool calls in the same turn; never call it alone.",
    schema: z.object({
      steps: z
        .array(
          z.object({
            id: z.string().min(1),
            title: z.string().min(1).max(160),
            status: z.enum(["pending", "in_progress", "done", "blocked"]),
          }),
        )
        .min(1)
        .max(12),
    }),
  },
);

export const requestDecisionTool = tool(
  async ({ kind, question, reason, options, impact, target }) => {
    const { workspaceId, threadId, actorId, snapshot } = requireContext();
    const decisionId = `dec_${crypto.randomUUID().slice(0, 8)}`;

    log.info("decision.requested", {
      decision_id: decisionId,
      kind,
      options_count: options?.length ?? 0,
      target: target ?? null,
    });

    const payload = {
      decision_id: decisionId,
      kind,
      question,
      reason,
      ...(options?.length ? { options } : {}),
      ...(impact ? { impact } : {}),
      ...(target ? { target } : {}),
    };

    const rawAnswer = interrupt(payload);
    const parsedAnswer: { answer: unknown; approved?: boolean; note?: string } =
      typeof rawAnswer === "object" && rawAnswer !== null && "answer" in rawAnswer
        ? (rawAnswer as { answer: unknown; approved?: boolean; note?: string })
        : { answer: rawAnswer };

    const approved =
      typeof parsedAnswer.approved === "boolean"
        ? parsedAnswer.approved
        : parsedAnswer.answer === true ||
          String(parsedAnswer.answer).toLowerCase() === "approve" ||
          String(parsedAnswer.answer).toLowerCase() === "setuju";

    if (kind === "approval" && target && approved) {
      snapshot.approvedTargets.add(target);
    }

    await saveAnswerOnce(getDb(), {
      workspaceId,
      threadId,
      questionId: decisionId,
      field: kind,
      answer: parsedAnswer.answer,
      answeredBy: actorId || null,
    }).catch(() => {});

    log.info("decision.answered", {
      decision_id: decisionId,
      kind,
      approved: kind === "approval" ? approved : null,
    });

    return JSON.stringify({
      ok: true,
      decision_id: decisionId,
      kind,
      answer: parsedAnswer.answer,
      ...(kind === "approval" ? { approved } : {}),
      ...(parsedAnswer.note ? { note: parsedAnswer.note } : {}),
    });
  },
  {
    name: "request_decision",
    description:
      "Pause execution to ask the user a clarifying question, request missing input data, or obtain approval before a destructive change. Provide 2-3 clear options with one marked recommended when applicable.",
    schema: z.object({
      kind: z.enum(["question", "input_data", "approval"]),
      question: z.string().min(1).max(500),
      reason: z.string().min(1).max(500),
      options: z
        .array(
          z.object({
            label: z.string().min(1).max(120),
            value: z.union([z.string(), z.number(), z.boolean()]),
            recommended: z.boolean().optional(),
          }),
        )
        .max(5)
        .optional(),
      impact: z
        .object({
          summary: z.string().max(400),
          diff: z.unknown().optional(),
        })
        .optional(),
      target: z.string().max(200).optional(),
    }),
  },
);

export const AGENT_TOOLS = [
  listDatasetsTool,
  profileDatasetTool,
  sampleRowsTool,
  distinctValuesTool,
  createDatasetTool,
  runQueryTool,
  listRecipesTool,
  saveRecipeTool,
  useRecipeTool,
  updateDataDictionaryTool,
  copyDatasetSnapshotTool,
  listCanvasesTool,
  createCanvasTool,
  deleteCanvasTool,
  createWidgetTool,
  updateWidgetTool,
  deleteWidgetTool,
  moveWidgetTool,
  linkCanvasesTool,
  unlinkCanvasesTool,
  updatePlanTool,
  requestDecisionTool,
] as const;

export type AgentTool = (typeof AGENT_TOOLS)[number];

export const TOOLS_BY_NAME = new Map<string, AgentTool>(
  AGENT_TOOLS.map((item) => [item.name, item]),
);

export const TOOL_ALLOWLIST = new Set<string>(TOOLS_BY_NAME.keys());

export const READ_ONLY_TOOLS = new Set<string>([
  "list_datasets",
  "profile_dataset",
  "sample_rows",
  "distinct_values",
  "list_recipes",
  "list_canvases",
]);

export const APPROVAL_GATED_TOOLS = new Set<string>(["delete_canvas"]);

function readStringArg(args: unknown, key: string): string {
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

// Validates tool allowlist, snapshot reference existence, and approval invariants only (no domain guards).
export function validateToolCall(
  toolName: string,
  args: unknown,
  snapshot: RunSnapshot | null = getRunSnapshot(),
): StructuredToolError | null {
  if (!TOOL_ALLOWLIST.has(toolName)) {
    return {
      ok: false,
      code: "NOT_FOUND",
      field: toolName,
      message: `Tool "${toolName}" is not registered.`,
    };
  }

  if (!snapshot) return null;

  if (
    toolName === "profile_dataset" ||
    toolName === "sample_rows" ||
    toolName === "distinct_values" ||
    toolName === "update_data_dictionary"
  ) {
    const datasetId = readStringArg(args, "dataset_id");
    if (datasetId && !snapshot.datasets.has(datasetId)) {
      return {
        ok: false,
        code: "DATASET_NOT_FOUND",
        field: datasetId,
        message: `Dataset "${datasetId}" not found in this thread.`,
      };
    }
  }

  if (toolName === "use_recipe") {
    const recipeId = readStringArg(args, "recipe_id");
    if (recipeId && !snapshot.recipes.has(recipeId)) {
      return {
        ok: false,
        code: "RECIPE_NOT_FOUND",
        field: recipeId,
        message: `Recipe "${recipeId}" not found in this thread.`,
      };
    }
  }

  if (toolName === "create_widget" || toolName === "delete_canvas") {
    const canvasId = readStringArg(args, "canvas_id");
    if (canvasId && !snapshot.canvases.has(canvasId)) {
      return {
        ok: false,
        code: "NOT_FOUND",
        field: canvasId,
        message: `Canvas "${canvasId}" not found in this workspace.`,
      };
    }
    if (
      toolName === "delete_canvas" &&
      canvasId &&
      !snapshot.approvedTargets.has(`delete_canvas:${canvasId}`)
    ) {
      return {
        ok: false,
        code: "APPROVAL_REQUIRED",
        field: canvasId,
        message: `Deleting canvas "${canvasId}" requires prior approval via request_decision(kind="approval", target="delete_canvas:${canvasId}").`,
      };
    }
  }

  if (
    toolName === "update_widget" ||
    toolName === "delete_widget" ||
    toolName === "move_widget"
  ) {
    const widgetId = readStringArg(args, "widget_id");
    if (widgetId && !snapshot.components.has(widgetId)) {
      return {
        ok: false,
        code: "NOT_FOUND",
        field: widgetId,
        message: `Widget "${widgetId}" not found in this workspace.`,
      };
    }
  }

  if (toolName === "link_canvases") {
    const srcId = readStringArg(args, "source_widget_id");
    const tgtId = readStringArg(args, "target_widget_id");
    if (srcId && !snapshot.components.has(srcId)) {
      return {
        ok: false,
        code: "NOT_FOUND",
        field: srcId,
        message: `Source widget "${srcId}" not found.`,
      };
    }
    if (tgtId && !snapshot.components.has(tgtId)) {
      return {
        ok: false,
        code: "NOT_FOUND",
        field: tgtId,
        message: `Target widget "${tgtId}" not found.`,
      };
    }
  }

  if (toolName === "unlink_canvases") {
    const linkId = readStringArg(args, "link_id");
    if (linkId && !snapshot.links.has(linkId)) {
      return {
        ok: false,
        code: "NOT_FOUND",
        field: linkId,
        message: `Link "${linkId}" not found.`,
      };
    }
  }

  return null;
}

export function getPhaseLabelForTool(toolName: string): string {
  if (READ_ONLY_TOOLS.has(toolName)) return "Membaca data yang tersedia";
  if (toolName === "run_query" || toolName === "use_recipe") {
    return "Menghitung hasil analisis";
  }
  if (toolName === "create_canvas") return "Menyiapkan kanvas baru";
  if (toolName === "delete_canvas") return "Menghapus kanvas";
  if (toolName === "create_widget") return "Menambahkan komponen ke kanvas";
  if (toolName === "update_widget") return "Memperbarui komponen kanvas";
  if (toolName === "delete_widget") return "Menghapus komponen kanvas";
  if (toolName === "move_widget") return "Menata ulang komponen kanvas";
  if (toolName === "link_canvases") return "Menghubungkan komponen kanvas";
  if (toolName === "unlink_canvases") return "Melepas hubungan komponen";
  if (toolName === "save_recipe") return "Menyimpan resep analisis";
  if (toolName === "create_dataset") return "Menyiapkan data hasil olahan";
  if (toolName === "request_decision") return "Menunggu persetujuan Anda";
  return "Memproses permintaan";
}
