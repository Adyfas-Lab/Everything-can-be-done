import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { profileTabularData } from "@/lib/data/profiler";
import { executeQuerySpec, type DatasetBundle } from "@/lib/data/query-engine";
import {
  QuerySpecSchema,
  type DataRow,
  type QuerySpec,
  type StructuredToolError,
} from "@/lib/data/types";
import { getDb } from "@/lib/db/client";
import {
  copyDatasetSnapshotToThread,
  createGenericDataset,
  loadDatasetsRowsByIds,
  updateDatasetColumns,
} from "@/lib/db/repositories/generic-datasets";
import { saveThreadRecipe } from "@/lib/db/repositories/recipes";
import {
  buildQueryCacheKey,
  setThreadQueryCacheEntry,
} from "../snapshot";
import {
  buildCompactColumnList,
  ensureDatasetRows,
  requireContext,
  summarizeDatasetRows,
} from "./shared";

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
  async ({ name, kind, columns, column_types, rows }) => {
    const { workspaceId, threadId, actorId, snapshot } = requireContext();
    const effectiveKind = kind ?? "raw";

    // Records datasets are schema-only from AI; rows come strictly from user submit_form/import_records.
    if (effectiveKind === "records") {
      const match = [...snapshot.components.values()].find((w) => {
        const d = w.datasetId ? snapshot.datasets.get(w.datasetId) : null;
        return (
          w.componentType === "table" &&
          d &&
          d.kind !== "derived" &&
          (d.name.toLowerCase() === name.trim().toLowerCase() ||
            columns.every((col) => d.columns.some((c) => c.name === col)))
        );
      });
      if (match)
        return JSON.stringify({
          ok: false,
          code: "VALIDATION_ERROR",
          message: "Gunakan tabel yang cocok atau klarifikasi tujuannya.",
          widget_id: match.id,
          dataset_id: match.datasetId,
        });
      if (rows && rows.length > 0) {
        return JSON.stringify({
          ok: false,
          code: "VALIDATION_ERROR",
          field: "rows",
          message:
            "AI cannot insert rows into a kind='records' dataset. Provide schema only (omit rows); users add rows via forms or import_records.",
        } satisfies StructuredToolError);
      }

      const safeName = name.trim().slice(0, 120) || "records";
      let maxVersion = 0;
      for (const ds of snapshot.datasets.values()) {
        if (ds.name === safeName && ds.version > maxVersion) maxVersion = ds.version;
      }

      const schemaColumns = columns.map((colName) => {
        const declaredType = column_types?.[colName] ?? "string";
        return {
          name: colName,
          type: declaredType,
          role:
            declaredType === "number"
              ? ("measure" as const)
              : declaredType === "date"
                ? ("time" as const)
                : ("dimension" as const),
          stats: { nullCount: 0, distinctCount: 0, sample: [] },
          confidence: 1,
        };
      });

      const created = await createGenericDataset(getDb(), {
        workspaceId,
        threadId,
        name: safeName,
        kind: "records",
        columns: schemaColumns,
        rows: [],
        provenance: { sourceName: safeName },
        contentHash: null,
        createdByRole: "agent",
        createdByUserId: actorId || null,
        knownNextVersion: maxVersion + 1,
      });
      snapshot.datasets.set(created.id, created);
      snapshot.datasetRowsCache.set(created.id, []);
      return JSON.stringify({
        ok: true,
        dataset_id: created.id,
        name: created.name,
        kind: created.kind,
        version: created.version,
        row_count: 0,
        columns: buildCompactColumnList(created.columns),
      });
    }

    if (!rows || rows.length === 0) {
      return JSON.stringify({
        ok: false,
        code: "VALIDATION_ERROR",
        field: "rows",
        message: "kind='raw' dataset requires at least 1 row.",
      } satisfies StructuredToolError);
    }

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
      kind: created.kind,
      version: created.version,
      row_count: created.rowCount,
      columns: buildCompactColumnList(created.columns),
    });
  },
  {
    name: "create_dataset",
    description:
      "Create a raw lookup dataset from user-supplied rows, OR an empty schema-only 'records' dataset for user form submissions (rows must be omitted when kind='records').",
    schema: z.object({
      name: z.string().min(1).max(120),
      kind: z.enum(["raw", "records"]).optional(),
      columns: z.array(z.string().min(1)).min(1).max(20),
      column_types: z
        .record(z.string(), z.enum(["number", "string", "date", "boolean"]))
        .optional(),
      rows: z
        .array(z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])))
        .max(500)
        .optional(),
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
  async ({ name, description, spec, output_columns }) => {
    const { workspaceId, threadId, snapshot } = requireContext();
    const existing = Array.from(snapshot.recipes.values()).find(
      (r) => r.name.toLowerCase() === name.trim().toLowerCase(),
    );
    if (existing) {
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
      name: existing ? existing.name : name.trim(),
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
