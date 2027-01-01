import type { BoundDataset } from "@/lib/ai-ui/binding-resolver";
import { resolveWorkspaceCanvas } from "@/lib/ai-ui/resolver";
import { runVerifikasiHasil, type WorkspaceData } from "@/lib/analysis";
import { getDb } from "@/lib/db/client";
import {
  getWorkspaceDatasetMetasByIds,
  loadDatasetsRowsByIds,
} from "@/lib/db/repositories/generic-datasets";
import {
  loadWorkspaceData,
  type DbOrTx,
} from "@/lib/db/repositories/workspaces";
import { log } from "@/lib/observability/log";

async function loadBoundDatasetsForComponents(
  ws: WorkspaceData,
  db: DbOrTx = getDb(),
): Promise<Map<string, BoundDataset>> {
  const datasetIds = Array.from(
    new Set(
      ws.canvasComponents
        .map((c) => c.datasetId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const map = new Map<string, BoundDataset>();
  if (datasetIds.length === 0) return map;

  const [metas, rowsMap] = await Promise.all([
    getWorkspaceDatasetMetasByIds(db, ws.workspaceId, datasetIds),
    loadDatasetsRowsByIds(db, ws.workspaceId, datasetIds),
  ]);

  for (const meta of metas) {
    map.set(meta.id, {
      id: meta.id,
      name: meta.name,
      kind: meta.kind,
      version: meta.version,
      columns: meta.columns,
      rows: rowsMap.get(meta.id) ?? [],
      provenance: meta.provenance as Record<string, unknown>,
    });
  }
  return map;
}

export function buildWorkspaceSnapshot(
  ws: WorkspaceData,
  boundDatasets?: Map<string, BoundDataset>,
) {
  const selfCheck = ws.datasets.rekonsiliasi
    ? runVerifikasiHasil(ws, "rekonsiliasi")
    : ws.datasets.estimasi
      ? runVerifikasiHasil(ws, "estimasi")
      : null;

  const canvasSnapshot = resolveWorkspaceCanvas(ws, selfCheck, boundDatasets);

  return {
    workspaceId: ws.workspaceId,
    canvases: canvasSnapshot.canvases,
    components: canvasSnapshot.components.map((c) =>
      c.dataset_id && boundDatasets?.get(c.dataset_id)?.provenance?.stale
        ? { ...c, title: c.title + " · Perlu diperbarui" }
        : c,
    ),
    links: canvasSnapshot.links,
    forms: ws.canvasForms.map((form) => ({
      id: form.id,
      canvas_id: form.canvasId,
      title: form.title,
      description: form.description,
      submit_label: form.submitLabel,
      inputs: [...form.inputs]
        .sort((a, b) => a.position - b.position)
        .map((input) => ({
          input_component_id: input.inputComponentId,
          position: input.position,
        })),
      created_at: form.createdAt,
      updated_at: form.updatedAt,
    })),
    feeRule: ws.feeRule,
    files: ws.files,
    pendingActions: ws.pendingActions,
    auditLogs: ws.auditLogs,
    selfCheck,
  };
}

export async function loadWorkspaceSnapshot(
  workspaceId: string,
  options: { threadId?: string | null } = {},
) {
  const startMs = performance.now();
  const { ws, boundDatasets } = await getDb().transaction(
    async (tx) => {
      const ws = await loadWorkspaceData(tx, workspaceId, {
        inTransaction: true,
        threadId: options.threadId,
      });
      const boundDatasets = await loadBoundDatasetsForComponents(ws, tx);
      return { ws, boundDatasets };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
  const snapshot = buildWorkspaceSnapshot(ws, boundDatasets);
  log.debug("hydrate", {
    workspace_id: workspaceId,
    thread_id: options.threadId ?? undefined,
    duration_ms: Math.round(performance.now() - startMs),
    component_count: ws.canvasComponents.length,
    bound_dataset_count: boundDatasets.size,
  });
  return snapshot;
}
