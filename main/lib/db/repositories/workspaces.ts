import { asc, desc, eq } from "drizzle-orm";
import { AppApiError } from "@/lib/api-error";
import type { getDb } from "@/lib/db/client";
import { toDateOnly, toIso, toRupiahNumber } from "@/lib/db/mappers";
import {
  approvalDecisions,
  auditLogs,
  canvases,
  canvasWidgets,
  datasets,
  drafts,
  feeRules,
  fileMappings,
  files,
  incomeRows,
  pendingActions,
  products,
  salesRows,
  workspaces,
  type WorkspaceRow,
} from "@/lib/db/schema";
import type {
  ActionJenis,
  AnalysisTemplateId,
  ApprovalDecision,
  AuditLogEntry,
  CanvasSection,
  CanvasWidgetSpec,
  ColumnProfile,
  EstimasiDataset,
  FileJenis,
  PendingAction,
  ProductMaster,
  RekonsiliasiDataset,
  RingkasanEksekutifDataset,
  StrategiHargaDataset,
  UploadedFileSummary,
  WidgetType,
  WorkspaceData,
} from "@/lib/analysis";

export type DbClient = ReturnType<typeof getDb>;
export type DbTx = Parameters<Parameters<DbClient["transaction"]>[0]>[0];
export type DbOrTx = DbClient | DbTx;

export async function getOwnedWorkspace(
  db: DbOrTx,
  userId: string,
): Promise<WorkspaceRow | null> {
  const [row] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.ownerId, userId))
    .limit(1);
  return row ?? null;
}

export async function lockWorkspace(
  tx: DbTx,
  workspaceId: string,
  ownerId: string,
): Promise<WorkspaceRow> {
  const [ws] = await tx
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .for("update")
    .limit(1);

  if (!ws || ws.ownerId !== ownerId) {
    throw new AppApiError(
      "WORKSPACE_NOT_FOUND",
      "Workspace tidak ditemukan.",
      404,
    );
  }
  return ws;
}

async function hydrateWorkspace(
  dbOrTx: DbOrTx,
  workspaceId: string,
): Promise<WorkspaceData> {
  const [wsRow] = await dbOrTx
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  if (!wsRow) {
    throw new AppApiError(
      "WORKSPACE_NOT_FOUND",
      "Workspace tidak ditemukan.",
      404,
    );
  }

  const [feeRow] = await dbOrTx
    .select()
    .from(feeRules)
    .where(eq(feeRules.workspaceId, workspaceId))
    .limit(1);

  const productRows = await dbOrTx
    .select()
    .from(products)
    .where(eq(products.workspaceId, workspaceId))
    .orderBy(asc(products.name));

  const fileRows = await dbOrTx
    .select({
      file: files,
      mapping: fileMappings.mapping,
    })
    .from(files)
    .leftJoin(fileMappings, eq(fileMappings.fileId, files.id))
    .where(eq(files.workspaceId, workspaceId))
    .orderBy(desc(files.uploadedAt));

  const salesDbRows = await dbOrTx
    .select({ row: salesRows })
    .from(salesRows)
    .innerJoin(files, eq(salesRows.fileId, files.id))
    .where(eq(salesRows.workspaceId, workspaceId))
    .orderBy(asc(files.uploadedAt), asc(salesRows.sourceRowIndex));

  const incomeDbRows = await dbOrTx
    .select({ row: incomeRows })
    .from(incomeRows)
    .innerJoin(files, eq(incomeRows.fileId, files.id))
    .where(eq(incomeRows.workspaceId, workspaceId))
    .orderBy(asc(files.uploadedAt), asc(incomeRows.sourceRowIndex));

  const activeDatasets = await dbOrTx
    .select()
    .from(datasets)
    .where(eq(datasets.workspaceId, workspaceId));

  const [canvasRow] = await dbOrTx
    .select()
    .from(canvases)
    .where(eq(canvases.workspaceId, workspaceId))
    .limit(1);

  const widgetRows = canvasRow
    ? await dbOrTx
        .select()
        .from(canvasWidgets)
        .where(eq(canvasWidgets.workspaceId, workspaceId))
        .orderBy(asc(canvasWidgets.position))
    : [];

  const actionRows = await dbOrTx
    .select()
    .from(pendingActions)
    .where(eq(pendingActions.workspaceId, workspaceId))
    .orderBy(desc(pendingActions.createdAt));

  const decisionRows = await dbOrTx
    .select()
    .from(approvalDecisions)
    .where(eq(approvalDecisions.workspaceId, workspaceId));

  const draftRows = await dbOrTx
    .select()
    .from(drafts)
    .where(eq(drafts.workspaceId, workspaceId))
    .orderBy(desc(drafts.createdAt));

  const auditRows = await dbOrTx
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.workspaceId, workspaceId))
    .orderBy(desc(auditLogs.createdAt));

  const productsMap = new Map<string, ProductMaster>();
  for (const p of productRows) {
    productsMap.set(p.name, {
      nama: p.name,
      hpp: p.hpp !== null ? toRupiahNumber(p.hpp) : null,
      hargaJual: toRupiahNumber(p.salePrice),
      ...(p.previousPrice !== null
        ? { hargaSebelumnya: toRupiahNumber(p.previousPrice) }
        : {}),
    });
  }

  const fileSummaries: UploadedFileSummary[] = fileRows.map(
    ({ file: f, mapping }) => ({
      id: f.id,
      jenis: f.kind as FileJenis,
      nama: f.name,
      mime: f.mimeType,
      ukuran: f.sizeBytes,
      sha256: f.sha256,
      rowCount: f.rowCount,
      headers: (f.headers as string[]) ?? [],
      kolomProfil: (f.columnProfile as ColumnProfile[]) ?? [],
      sampleTersamar: (f.maskedSample as Array<Record<string, string>>) ?? [],
      status: f.status as "terunggah" | "terpetakan",
      ...(mapping ? { mapping: mapping as Record<string, string> } : {}),
      ...(f.status === "terpetakan"
        ? {
            duplikatDihapus: f.duplicateRowsRemoved,
            konflikBaris: f.conflictRows,
          }
        : {}),
      uploadedAt: toIso(f.uploadedAt),
      ...(f.confirmedAt ? { confirmedAt: toIso(f.confirmedAt) } : {}),
    }),
  );

  const hydratedDatasets: WorkspaceData["datasets"] = {};
  for (const ds of activeDatasets) {
    if (!ds.isActive) continue;
    const payload = {
      ...(ds.payload as Record<string, unknown>),
      versi: ds.version,
      createdAt: toIso(ds.createdAt),
    };
    if (ds.kind === "estimasi") {
      hydratedDatasets.estimasi = payload as unknown as EstimasiDataset;
    } else if (ds.kind === "rekonsiliasi") {
      hydratedDatasets.rekonsiliasi = payload as unknown as RekonsiliasiDataset;
    } else if (ds.kind === "strategi_harga") {
      hydratedDatasets.strategiHarga =
        payload as unknown as StrategiHargaDataset;
    } else if (ds.kind === "ringkasan_eksekutif") {
      hydratedDatasets.ringkasanEksekutif =
        payload as unknown as RingkasanEksekutifDataset;
    }
  }

  const mappedWidgets: CanvasWidgetSpec[] = widgetRows.map((w) => ({
    id: w.widgetKey,
    section: w.section as CanvasSection,
    type: w.type as WidgetType,
    judul: w.title,
    sumber: w.sourceKey,
    opsi: (w.options as Record<string, string | number | boolean>) ?? {},
  }));

  const mappedActions: PendingAction[] = actionRows.map((a) => ({
    id: a.id,
    jenis: a.kind as ActionJenis,
    target: a.target,
    parameter: (a.parameters as Record<string, string | number>) ?? {},
    ...(a.finalParameters
      ? {
          parameterFinal: a.finalParameters as Record<string, string | number>,
        }
      : {}),
    alasan: a.reason,
    bukti: (a.evidence as Record<string, string | number>) ?? {},
    preview: a.preview,
    status: a.status as PendingAction["status"],
    ...(a.note ? { catatan: a.note } : {}),
    createdAt: toIso(a.createdAt),
    ...(a.appliedAt ? { appliedAt: toIso(a.appliedAt) } : {}),
  }));

  const decisionMap = new Map<string, ApprovalDecision>();
  for (const d of decisionRows) {
    decisionMap.set(d.actionId, {
      id: d.id,
      actionId: d.actionId,
      decision: d.decision as ApprovalDecision["decision"],
      ...(d.finalParameters
        ? {
            parameterFinal: d.finalParameters as Record<string, string | number>,
          }
        : {}),
      ...(d.note ? { catatan: d.note } : {}),
      decidedAt: toIso(d.decidedAt),
    });
  }

  // Derive undoneAt from append-only undo rows instead of mutating original audit_logs.
  const undoneByAuditId = new Map<string, string>();
  for (const row of auditRows) {
    if (row.undoOfAuditId) {
      undoneByAuditId.set(row.undoOfAuditId, toIso(row.createdAt));
    }
  }

  const mappedAuditLogs: AuditLogEntry[] = auditRows.map((row) => ({
    id: row.id,
    actor: row.actor as AuditLogEntry["actor"],
    aksi: row.action,
    target: row.target,
    sebelum: (row.beforeValue as Record<string, unknown> | null) ?? null,
    sesudah: (row.afterValue as Record<string, unknown> | null) ?? null,
    ...(row.refActionId ? { refActionId: row.refActionId } : {}),
    ...(row.undoSnapshot
      ? { undoSnapshot: row.undoSnapshot as AuditLogEntry["undoSnapshot"] }
      : {}),
    ...(undoneByAuditId.has(row.id)
      ? { undoneAt: undoneByAuditId.get(row.id) }
      : {}),
    createdAt: toIso(row.createdAt),
  }));

  return {
    workspaceId: wsRow.id,
    feeRule: feeRow
      ? {
          kanal: feeRow.channel,
          persenPotongan: toRupiahNumber(feeRow.feePercent),
          biayaTetap: toRupiahNumber(feeRow.fixedFee),
          updatedAt: toIso(feeRow.updatedAt),
        }
      : {
          kanal: "Marketplace Default",
          persenPotongan: 8,
          biayaTetap: 0,
          updatedAt: new Date().toISOString(),
        },
    products: productsMap,
    salesRows: salesDbRows.map(({ row: s }) => ({
      id: s.id,
      orderId: s.orderId,
      produk: s.product,
      qty: s.qty,
      hargaSatuan: toRupiahNumber(s.unitPrice),
      tanggal: toDateOnly(s.saleDate),
      status: s.status as "selesai" | "diproses" | "batal" | "retur",
      rowHash: s.rowHash,
      isDuplicate: s.isDuplicate,
      excluded: s.excluded,
    })),
    incomeRows: incomeDbRows.map(({ row: ir }) => ({
      id: ir.id,
      orderId: ir.orderId,
      jumlahBersih: toRupiahNumber(ir.netAmount),
      potonganTotal:
        ir.totalDeduction !== null ? toRupiahNumber(ir.totalDeduction) : null,
      tanggalCair: toDateOnly(ir.payoutDate),
      isRefund: ir.isRefund,
      rowHash: ir.rowHash,
    })),
    files: fileSummaries,
    datasets: hydratedDatasets,
    activeTemplateId: (canvasRow?.templateId ??
      "ringkasan_eksekutif") as AnalysisTemplateId,
    canvasWidgets: mappedWidgets,
    pendingActions: mappedActions,
    approvalDecisions: decisionMap,
    auditLogs: mappedAuditLogs,
    drafts: draftRows.map((dr) => ({
      id: dr.id,
      target: dr.target,
      isi: dr.content,
      createdAt: toIso(dr.createdAt),
      archived: dr.archived,
    })),
  };
}

export async function loadWorkspaceData(
  dbOrTx: DbOrTx,
  workspaceId: string,
  options: { inTransaction?: boolean } = {},
): Promise<WorkspaceData> {
  if (options.inTransaction) {
    return hydrateWorkspace(dbOrTx, workspaceId);
  }
  const db = dbOrTx as DbClient;
  return db.transaction((tx) => hydrateWorkspace(tx, workspaceId), {
    isolationLevel: "repeatable read",
    accessMode: "read only",
  });
}
