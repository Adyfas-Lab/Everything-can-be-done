import { resolveWorkspaceCanvas } from "@/lib/ai-ui/resolver";
import { runVerifikasiHasil, type WorkspaceData } from "@/lib/analysis";
import { getDb } from "@/lib/db/client";
import { loadWorkspaceData, lockWorkspace } from "@/lib/db/repositories/workspaces";
import { seedDemoWorkspaceDb } from "./seed";

export function buildWorkspaceSnapshot(ws: WorkspaceData) {
  const selfCheck = ws.datasets.rekonsiliasi
    ? runVerifikasiHasil(ws, "rekonsiliasi")
    : ws.datasets.estimasi
      ? runVerifikasiHasil(ws, "estimasi")
      : null;

  const canvasSnapshot = resolveWorkspaceCanvas(ws, selfCheck);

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
  return buildWorkspaceSnapshot(ws);
}

export async function getGuardContext(workspaceId: string) {
  const ws = await loadWorkspaceData(getDb(), workspaceId);
  const hppKosong: string[] = [];
  for (const row of ws.salesRows) {
    if (row.excluded) continue;
    const prod = ws.products.get(row.produk);
    if (!prod || prod.hpp === null || prod.hpp < 0) {
      if (!hppKosong.includes(row.produk)) {
        hppKosong.push(row.produk);
      }
    }
  }

  return {
    workspaceId: ws.workspaceId,
    hppKosong,
    adaEstimasi: Boolean(ws.datasets.estimasi),
    fileIds: new Set(ws.files.map((f) => f.id)),
    actionStatuses: new Map(ws.pendingActions.map((a) => [a.id, a.status])),
    canvasIds: new Set(ws.canvases.map((c) => c.id)),
    componentIds: new Set(ws.canvasComponents.map((c) => c.id)),
    linkIds: new Set(ws.canvasLinks.map((l) => l.id)),
    decisionFor: (actionId: string) => {
      const dec = ws.approvalDecisions.get(actionId);
      return dec ? { status: dec.decision } : null;
    },
  };
}

export async function seedDemoAction(params: {
  workspaceId: string;
  actorId: string;
}) {
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    return seedDemoWorkspaceDb(tx, {
      workspaceId: params.workspaceId,
      uploadedBy: params.actorId,
    });
  });
}
