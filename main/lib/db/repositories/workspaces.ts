import { frameBase as canvases } from "@/lib/db/schema/datasets";
import { log } from "@/lib/observability/log";
import { and, asc, desc, eq, sql, getTableColumns, inArray } from "drizzle-orm";
import { AppApiError } from "@/lib/api-error";
import type { getDb } from "@/lib/db/client";
import { toDateOnly, toIso, toRupiahNumber } from "@/lib/db/mappers";
import {
  approvalDecisions,
  auditLogs,
  canvasComponents,
  canvasFormInputs,
  canvasForms,
  canvasLinks,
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
  ApprovalDecision,
  AuditLogEntry,
  CanvasComponentRecord,
  CanvasFormRecord,
  CanvasFrameRecord,
  CanvasLinkRecord,
  CanvasSize,
  ColumnProfile,
  EstimasiDataset,
  FileJenis,
  PendingAction,
  ProductMaster,
  RekonsiliasiDataset,
  RingkasanEksekutifDataset,
  StrategiHargaDataset,
  UploadedFileSummary,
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

// Apply thread ownership before transferring component configuration and links.
export function frameScope(db: DbOrTx, workspaceId: string, threadId?: string | null) {
  const canvasScope =
    threadId === null
      ? sql`false`
      : threadId
        ? and(
            eq(canvases.workspaceId, workspaceId),
            eq(canvases.threadId, threadId),
          )
        : eq(canvases.workspaceId, workspaceId);
  const ids = db.select({ id: canvases.id }).from(canvases).where(canvasScope);
  const component = and(eq(canvasComponents.workspaceId, workspaceId), inArray(canvasComponents.canvasId, ids));
  const form = and(eq(canvasForms.workspaceId, workspaceId), inArray(canvasForms.canvasId, ids));
  return {
    canvas: canvasScope,
    component,
    form,
    link: and(
      eq(canvasLinks.workspaceId, workspaceId),
      inArray(canvasLinks.sourceComponentId, db.select({id: canvasComponents.id}).from(canvasComponents).where(component)),
    ),
    input: and(
      eq(canvasFormInputs.workspaceId, workspaceId),
      inArray(canvasFormInputs.formId, db.select({id: canvasForms.id}).from(canvasForms).where(form)),
    ),
  };
}

async function hydrateWorkspace(
  dbOrTx: DbOrTx,
  workspaceId: string,
  options: { threadId?: string | null } = {},
): Promise<WorkspaceData> {
  const hydrateStartMs = performance.now();
  const scope = frameScope(dbOrTx, workspaceId, options.threadId);
  const [
    [wsRow],
    [feeRow],
    productRows,
    fileRows,
    salesDbRows,
    incomeDbRows,
    activeDatasets,
    canvasRows,
    componentRows,
    linkRows,
    actionRows,
    decisionRows,
    draftRows,
    auditRows,
    formRows,
    formInputRows,
  ] = await Promise.all([
    dbOrTx
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .limit(1),
    dbOrTx
      .select()
      .from(feeRules)
      .where(eq(feeRules.workspaceId, workspaceId))
      .limit(1),
    dbOrTx
      .select()
      .from(products)
      .where(eq(products.workspaceId, workspaceId))
      .orderBy(asc(products.name)),
    dbOrTx
      .select({
        file: files,
        mapping: fileMappings.mapping,
      })
      .from(files)
      .leftJoin(fileMappings, eq(fileMappings.fileId, files.id))
      .where(eq(files.workspaceId, workspaceId))
      .orderBy(desc(files.uploadedAt)),
    dbOrTx
      .select({ row: salesRows })
      .from(salesRows)
      .innerJoin(files, eq(salesRows.fileId, files.id))
      .where(eq(salesRows.workspaceId, workspaceId))
      .orderBy(asc(files.uploadedAt), asc(salesRows.sourceRowIndex)),
    dbOrTx
      .select({ row: incomeRows })
      .from(incomeRows)
      .innerJoin(files, eq(incomeRows.fileId, files.id))
      .where(eq(incomeRows.workspaceId, workspaceId))
      .orderBy(asc(files.uploadedAt), asc(incomeRows.sourceRowIndex)),
    dbOrTx
      .select()
      .from(datasets)
      .where(and(eq(datasets.workspaceId, workspaceId), eq(datasets.isActive, true),
        inArray(datasets.kind, ["estimasi", "rekonsiliasi", "strategi_harga", "ringkasan_eksekutif"]))),
    dbOrTx
      .select({
        ...getTableColumns(canvases),
        // Reading whole-row JSON also works before the layout columns exist.
        offsetX: sql<number | null>`(to_jsonb(canvases)->>'offset_x')::integer`,
        offsetY: sql<number | null>`(to_jsonb(canvases)->>'offset_y')::integer`,
      })
      .from(canvases)
      .where(scope.canvas)
      .orderBy(asc(canvases.position), asc(canvases.createdAt)),
    dbOrTx
      .select()
      .from(canvasComponents)
      .where(scope.component)
      .orderBy(asc(canvasComponents.position), asc(canvasComponents.createdAt)),
    dbOrTx
      .select()
      .from(canvasLinks)
      .where(scope.link)
      .orderBy(asc(canvasLinks.createdAt)),
    dbOrTx
      .select()
      .from(pendingActions)
      .where(eq(pendingActions.workspaceId, workspaceId))
      .orderBy(desc(pendingActions.createdAt)),
    dbOrTx
      .select()
      .from(approvalDecisions)
      .where(eq(approvalDecisions.workspaceId, workspaceId)),
    dbOrTx
      .select()
      .from(drafts)
      .where(eq(drafts.workspaceId, workspaceId))
      .orderBy(desc(drafts.createdAt)),
    dbOrTx
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.workspaceId, workspaceId))
      .orderBy(desc(auditLogs.createdAt)),
    dbOrTx
      .select()
      .from(canvasForms)
      .where(scope.form)
      .orderBy(asc(canvasForms.createdAt)),
    dbOrTx
      .select()
      .from(canvasFormInputs)
      .where(scope.input)
      .orderBy(asc(canvasFormInputs.position)),
  ]);

  if (!wsRow) {
    throw new AppApiError(
      "WORKSPACE_NOT_FOUND",
      "Workspace tidak ditemukan.",
      404,
    );
  }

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

  const visibleCanvasIds = new Set(canvasRows.map((c) => c.id));
  const visibleComponentRows =
    options.threadId === undefined
      ? componentRows
      : componentRows.filter((c) => visibleCanvasIds.has(c.canvasId));
  const visibleLinkRows =
    options.threadId === undefined
      ? linkRows
      : (() => {
          const visibleComponentIds = new Set(
            visibleComponentRows.map((c) => c.id),
          );
          return linkRows.filter(
            (l) =>
              visibleComponentIds.has(l.sourceComponentId) &&
              visibleComponentIds.has(l.targetComponentId),
          );
        })();
  const visibleFormRows = formRows.filter((f) =>
    visibleCanvasIds.has(f.canvasId),
  );
  const visibleFormIds = new Set(visibleFormRows.map((f) => f.id));
  const inputsByFormId = new Map<
    string,
    Array<{ inputComponentId: string; position: number }>
  >();
  for (const input of formInputRows) {
    if (!visibleFormIds.has(input.formId)) continue;
    const list = inputsByFormId.get(input.formId) ?? [];
    list.push({
      inputComponentId: input.inputComponentId,
      position: input.position,
    });
    inputsByFormId.set(input.formId, list);
  }
  for (const list of inputsByFormId.values()) {
    list.sort((a, b) => a.position - b.position);
  }

  const mappedForms: CanvasFormRecord[] = visibleFormRows.map((f) => ({
    id: f.id,
    canvasId: f.canvasId,
    title: f.title,
    description: f.description ?? null,
    submitLabel: f.submitLabel,
    inputs: inputsByFormId.get(f.id) ?? [],
    createdAt: toIso(f.createdAt),
    updatedAt: toIso(f.updatedAt),
  }));

  const mappedCanvases: CanvasFrameRecord[] = canvasRows.map((c) => ({
    id: c.id,
    nama: c.name,
    deskripsi: c.description ?? null,
    urutan: c.position,
    x: c.offsetX ?? undefined,
    y: c.offsetY ?? undefined,
    createdAt: toIso(c.createdAt),
    updatedAt: toIso(c.updatedAt),
  }));

  const mappedComponents: CanvasComponentRecord[] = visibleComponentRows.map((c) => ({
    id: c.id,
    canvasId: c.canvasId,
    componentType: c.componentType,
    title: c.title,
    sourceKey: c.sourceKey ?? null,
    datasetId: c.datasetId ?? null,
    datasetVersion: c.datasetVersion ?? null,
    mapping: (c.mapping as Record<string, unknown>) ?? {},
    provenance: (c.provenance as Record<string, unknown>) ?? {},
    props: (c.props as Record<string, unknown>) ?? {},
    appearance: (c.appearance as Record<string, unknown>) ?? {},
    inputValue:
      typeof c.inputValue === "number" ||
      typeof c.inputValue === "string" ||
      typeof c.inputValue === "boolean" ||
      (typeof c.inputValue === "object" && c.inputValue !== null && !Array.isArray(c.inputValue))
        ? (c.inputValue as number | string | boolean | Record<string, unknown>)
        : null,
    urutan: c.position,
    ukuran: c.size as CanvasSize,
    createdAt: toIso(c.createdAt),
    updatedAt: toIso(c.updatedAt),
  }));

  const mappedLinks: CanvasLinkRecord[] = visibleLinkRows.map((l) => ({
    id: l.id,
    sourceComponentId: l.sourceComponentId,
    sourcePort: l.sourcePort,
    targetComponentId: l.targetComponentId,
    targetPort: l.targetPort,
    relationKind:
      l.relationKind === "record_field" || l.relationKind === "dataset_feed"
        ? l.relationKind
        : "value",
    config: (l.config as Record<string, unknown>) ?? {},
    createdAt: toIso(l.createdAt),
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
      ? {
          undoSnapshot:
            (row.undoSnapshot as { kind?: string }).kind === "records"
              ? {
                  kind: "records" as const,
                  target: row.target,
                  previousValue: {},
                }
              : (row.undoSnapshot as AuditLogEntry["undoSnapshot"]),
        }
      : {}),
    ...(undoneByAuditId.has(row.id)
      ? { undoneAt: undoneByAuditId.get(row.id) }
      : {}),
    createdAt: toIso(row.createdAt),
  }));

  const hydrateDurationMs = Math.round(performance.now() - hydrateStartMs);
  log.debug("workspace.hydrated", {
    workspace_id: workspaceId,
    duration_ms: hydrateDurationMs,
    row_count: salesDbRows.length + incomeDbRows.length,
    query_count: 16,
  });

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
    canvases: mappedCanvases,
    canvasComponents: mappedComponents,
    canvasLinks: mappedLinks,
    canvasForms: mappedForms,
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
  options: { inTransaction?: boolean; threadId?: string | null } = {},
): Promise<WorkspaceData> {
  const scope = { threadId: options.threadId };
  if (options.inTransaction) {
    return hydrateWorkspace(dbOrTx, workspaceId, scope);
  }
  const db = dbOrTx as DbClient;
  return db.transaction((tx) => hydrateWorkspace(tx, workspaceId, scope), {
    isolationLevel: "repeatable read",
    accessMode: "read only",
  });
}
