import { createHash } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { datasets, datasetRows, canvasComponents } from "@/lib/db/schema";
import { loadDatasetsRowsByIds } from "@/lib/db/repositories/generic-datasets";
import type { DbTx } from "@/lib/db/repositories/workspaces";
import type { DataRow, ColumnMeta, DatasetProvenance } from "@/lib/data/types";
import { executeQuerySpec, type DatasetBundle } from "@/lib/data/query-engine";
import {
  computeScorecard,
  computeVarianceBridge,
  computeTrendForecast,
} from "@/lib/data/analysis-p0";

type Dataset = typeof datasets.$inferSelect;
type Node = { id: string; parents: string[] };
export function refreshOrder(roots: string[], nodes: Node[]) {
  const affected = new Set(roots);
  let size = -1;
  while (size !== affected.size) {
    size = affected.size;
    for (const n of nodes)
      if (n.parents.some((id) => affected.has(id))) affected.add(n.id);
  }
  const pending = new Set(
    nodes.filter((n) => affected.has(n.id)).map((n) => n.id),
  );
  const order: string[] = [];
  while (pending.size) {
    const ready = nodes.filter(
      (n) => pending.has(n.id) && n.parents.every((id) => !pending.has(id)),
    );
    if (!ready.length) break;
    for (const n of ready) {
      pending.delete(n.id);
      order.push(n.id);
    }
  }
  return { order, blocked: [...pending] };
}

export function calculate(
  p: DatasetProvenance,
  bundles: Record<string, DatasetBundle>,
): DataRow[] {
  if (p.query) {
    const result = executeQuerySpec(p.query, bundles);
    if (!result.ok) throw Error(result.code);
    return result.rows;
  }
  const rows = Object.values(bundles)[0]?.rows;
  const a = p.parameters;
  if (!a || !rows) throw Error("Missing definition");
  if (!rows.length) return [];
  switch (p.analysisTool) {
    case "build_scorecard":
      return computeScorecard({
        rows,
        metricCol: String(a.metric_column),
        actualCol: String(a.actual_column),
        targetCol: (a.target_column as string) || undefined,
        onTrackThresholdPct: Number(a.on_track_threshold_pct),
        watchThresholdPct: Number(a.watch_threshold_pct),
      }).rows.map((r) => ({ ...r }));
    case "analyze_variance":
      return computeVarianceBridge({
        rows,
        labelCol: String(a.label_column),
        baselineCol: String(a.baseline_column),
        actualCol: String(a.actual_column),
        maxDrivers: Number(a.max_drivers),
        baselineLabel: a.baseline_label as string,
        totalLabel: a.total_label as string,
      }).steps.map((r) => ({ ...r }));
    case "forecast_trend":
      return computeTrendForecast({
        rows,
        periodCol: String(a.period_column),
        valueCol: String(a.value_column),
        method: a.method as "linear_trend" | "moving_average",
        windowSize: (a.window_size as number) || undefined,
        horizon: Number(a.horizon),
      }).rows.map((r) => ({ ...r }));
    default:
      throw Error("Unknown analysis");
  }
}

// Caller owns the workspace lock. A savepoint protects the previous result of each branch.
export async function refreshRecords(
  tx: DbTx,
  workspaceId: string,
  roots: string[],
) {
  const report = { updated: [] as string[], stale: [] as string[] };
  if (!roots.length) return report;
  const sources = await tx
    .select()
    .from(datasets)
    .where(
      and(eq(datasets.workspaceId, workspaceId), inArray(datasets.id, roots)),
    );
  const threads = [
    ...new Set(
      sources.map((d) => d.threadId).filter((id): id is string => !!id),
    ),
  ];
  if (!threads.length) return report;
  const all = await tx
    .select()
    .from(datasets)
    .where(
      and(
        eq(datasets.workspaceId, workspaceId),
        inArray(datasets.threadId, threads),
      ),
    );
  const byId = new Map(all.map((d) => [d.id, d]));
  const graph = all
    .filter((d) => d.kind === "derived")
    .map((d) => ({
      id: d.id,
      parents: ((d.provenance as DatasetProvenance).parents ?? [])
        .filter((p) => p.threadId === d.threadId)
        .map((p) => p.datasetId),
    }));
  const { order, blocked } = refreshOrder(roots, graph);
  const rows = await loadDatasetsRowsByIds(tx, workspaceId, [
    ...new Set([
      ...roots,
      ...graph.filter((n) => order.includes(n.id)).flatMap((n) => n.parents),
    ]),
  ]);
  const failed = new Set(blocked);
  const maxVersionByKey = new Map<string, number>();
  for (const item of all) {
    const key = `${item.threadId ?? ""}:${item.name}`;
    const prev = maxVersionByKey.get(key) ?? 0;
    if (item.version > prev) maxVersionByKey.set(key, item.version);
  }

  async function save(
    db: DbTx,
    d: Dataset,
    data: DataRow[],
    provenance: DatasetProvenance,
  ) {
    const key = `${d.threadId ?? ""}:${d.name}`;
    const version = (maxVersionByKey.get(key) ?? 0) + 1;
    maxVersionByKey.set(key, version);
    const patch = {
      version,
      rowCount: data.length,
      provenance,
      contentHash: createHash("sha256")
        .update(JSON.stringify([d.columns, data]))
        .digest("hex"),
    };
    await db.update(datasets).set(patch).where(eq(datasets.id, d.id));
    await db
      .update(canvasComponents)
      .set({ datasetVersion: version })
      .where(eq(canvasComponents.datasetId, d.id));
    Object.assign(d, patch);
    rows.set(d.id, data);
  }
  for (const id of new Set(roots)) {
    const d = byId.get(id);
    if (d)
      await save(tx, d, rows.get(id) ?? [], d.provenance as DatasetProvenance);
  }
  const chunkSize = 500;
  for (const id of [...order, ...blocked]) {
    const d = byId.get(id)!;
    const p = d.provenance as DatasetProvenance;
    try {
      if (failed.has(id)) throw Error("Cyclic analysis");
      const bundles: Record<string, DatasetBundle> = {};
      const parents = (p.parents ?? []).map((ref) => {
        const src = byId.get(ref.datasetId);
        if (
          !src ||
          src.threadId !== d.threadId ||
          failed.has(src.id) ||
          (src.provenance as DatasetProvenance).stale
        )
          throw Error("Invalid parent");
        bundles[src.id] = {
          id: src.id,
          name: src.name,
          columns: src.columns as ColumnMeta[],
          rows: rows.get(src.id) ?? [],
        };
        return { ...ref, version: src.version };
      });
      const data = calculate(p, bundles);
      const nextRows = data.map((row, rowIndex) => ({
        workspaceId,
        datasetId: id,
        rowIndex,
        data: row,
      }));
      await tx.transaction(async (db) => {
        await db.delete(datasetRows).where(eq(datasetRows.datasetId, id));
        for (let i = 0; i < nextRows.length; i += chunkSize) {
          await db.insert(datasetRows).values(nextRows.slice(i, i + chunkSize));
        }
        await save(db, d, data, { ...p, parents, stale: false });
      });
      report.updated.push(d.name);
    } catch (error) {
      console.error("analysis.refresh", { id, error });
      failed.add(id);
      report.stale.push(d.name);
      await tx
        .update(datasets)
        .set({ provenance: { ...p, stale: true } })
        .where(eq(datasets.id, id));
    }
  }
  return report;
}
