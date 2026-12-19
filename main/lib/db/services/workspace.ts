import {
  ANALYSIS_TEMPLATES,
  resolveCanvas,
  runVerifikasiHasil,
  type WorkspaceData,
} from "@/lib/analysis";
import { getDb } from "@/lib/db/client";
import { loadWorkspaceData, lockWorkspace } from "@/lib/db/repositories/workspaces";
import { seedDemoWorkspaceDb } from "./seed";

export function buildWorkspaceSnapshot(ws: WorkspaceData) {
  const selfCheck = ws.datasets.rekonsiliasi
    ? runVerifikasiHasil(ws, "rekonsiliasi")
    : ws.datasets.estimasi
      ? runVerifikasiHasil(ws, "estimasi")
      : null;

  return {
    workspaceId: ws.workspaceId,
    activeTemplateId: ws.activeTemplateId,
    templates: Object.values(ANALYSIS_TEMPLATES).map((item) => ({
      id: item.id,
      nama: item.nama,
      deskripsi: item.deskripsi,
      fokus: item.fokus,
    })),
    feeRule: ws.feeRule,
    files: ws.files,
    canvas: resolveCanvas(ws),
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

  const fileIds = new Set(ws.files.map((f) => f.id));
  const actionStatuses = new Map(ws.pendingActions.map((a) => [a.id, a.status]));

  return {
    workspaceId: ws.workspaceId,
    hppKosong,
    adaEstimasi: Boolean(ws.datasets.estimasi),
    fileIds,
    actionStatuses,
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
