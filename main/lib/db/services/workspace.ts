import type { BoundDataset } from "@/lib/ai-ui/binding-resolver";
import { resolveWorkspaceCanvas } from "@/lib/ai-ui/resolver";
import { runVerifikasiHasil, type WorkspaceData } from "@/lib/analysis";
import { getDb } from "@/lib/db/client";
import {
  getWorkspaceDatasetMeta,
  loadDatasetsRowsByIds,
} from "@/lib/db/repositories/generic-datasets";
import { loadWorkspaceData } from "@/lib/db/repositories/workspaces";

async function loadBoundDatasetsForComponents(
  ws: WorkspaceData,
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

  const db = getDb();
  const [metas, rowsMap] = await Promise.all([
    Promise.all(datasetIds.map((id) => getWorkspaceDatasetMeta(db, ws.workspaceId, id))),
    loadDatasetsRowsByIds(db, ws.workspaceId, datasetIds),
  ]);

  for (const meta of metas) {
    if (!meta) continue;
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
    components: canvasSnapshot.components,
    links: canvasSnapshot.links,
    feeRule: ws.feeRule,
    files: ws.files,
    pendingActions: ws.pendingActions,
    auditLogs: ws.auditLogs,
    selfCheck,
  };
}

export async function loadWorkspaceSnapshot(workspaceId: string) {
  const ws = await loadWorkspaceData(getDb(), workspaceId);
  const boundDatasets = await loadBoundDatasetsForComponents(ws);
  return buildWorkspaceSnapshot(ws, boundDatasets);
}
