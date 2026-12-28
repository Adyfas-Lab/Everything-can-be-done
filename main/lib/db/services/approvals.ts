import { and, eq, sql } from "drizzle-orm";
import { datasets, datasetRows } from "@/lib/db/schema";
import { refreshRecords } from "./refresh";
import { AppApiError } from "@/lib/api-error";
import { toRupiahNumber } from "@/lib/db/mappers";
import { getDb } from "@/lib/db/client";
import {
  createOpenPendingAction,
  findActionByIdForUpdate,
  mapPendingActionRow,
  markActionStatus,
} from "@/lib/db/repositories/actions";
import {
  findApprovalByActionId,
  insertApprovalDecision,
} from "@/lib/db/repositories/approvals";
import {
  appendAuditLog,
  findAuditById,
  findUndoOfAudit,
} from "@/lib/db/repositories/audit";
import { archiveDraft, insertDraft } from "@/lib/db/repositories/drafts";
import {
  getFeeRule,
  restoreFeeRulePercent,
  updateFeeRulePercent,
} from "@/lib/db/repositories/feeRules";
import {
  findProductByName,
  restoreProductPrice,
  updateProductPrice,
} from "@/lib/db/repositories/products";
import { lockWorkspace } from "@/lib/db/repositories/workspaces";
import type { ActionJenis, AuditLogEntry, PendingAction } from "@/lib/analysis";
import { recomputeAllInTx, seedDefaultSuggestedActionsInTx } from "./analysis";

function readNumericParam(
  params: Record<string, string | number>,
  keys: string[],
): number | null {
  for (const key of keys) {
    const val = params[key];
    if (typeof val === "number" && Number.isFinite(val)) return val;
    if (typeof val === "string" && val.trim() !== "") {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

function stableJsonEqual(a: unknown, b: unknown): boolean {
  const norm = (val: unknown): string => {
    if (!val || typeof val !== "object") return JSON.stringify(val ?? null);
    const obj = val as Record<string, unknown>;
    const sorted = Object.keys(obj)
      .sort()
      .reduce<Record<string, unknown>>((acc, key) => {
        acc[key] = obj[key];
        return acc;
      }, {});
    return JSON.stringify(sorted);
  };
  return norm(a) === norm(b);
}

export async function createPendingActionService(params: {
  workspaceId: string;
  actorId: string;
  threadId?: string | null;
  jenis: ActionJenis;
  target: string;
  parameter: Record<string, string | number>;
  alasan: string;
  bukti: Record<string, string | number>;
  preview?: string;
}): Promise<{ action: PendingAction; existing: boolean }> {
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    let preview = params.preview;
    if (!preview) {
      if (params.jenis === "perbarui_tarif_potongan") {
        const fee = await getFeeRule(tx, params.workspaceId);
        const oldPct = fee ? toRupiahNumber(fee.feePercent) : 8;
        const nextPct =
          params.parameter.persen_potongan ?? params.parameter.persenPotongan;
        preview = `Tarif potongan ${params.target}: ${oldPct}% -> ${nextPct}%`;
      } else if (params.jenis === "usulkan_harga_baru") {
        const prod = await findProductByName(
          tx,
          params.workspaceId,
          params.target,
        );
        const oldPrice = prod ? toRupiahNumber(prod.salePrice) : 0;
        const nextPrice = Number(
          params.parameter.harga_baru ?? params.parameter.hargaJual ?? 0,
        );
        preview = `Harga jual ${params.target}: Rp${oldPrice.toLocaleString("id-ID")} -> Rp${nextPrice.toLocaleString("id-ID")}`;
      } else {
        preview = `Simpan draf komplain untuk ${params.target}`;
      }
    }

    return createOpenPendingAction(tx, {
      workspaceId: params.workspaceId,
      threadId: params.threadId ?? null,
      kind: params.jenis,
      target: params.target,
      parameters: params.parameter,
      reason: params.alasan,
      evidence: params.bukti,
      preview,
    });
  });
}

export async function decidePendingActionService(params: {
  workspaceId: string;
  actorId: string;
  actionId: string;
  decision: "setuju" | "ubah" | "tolak";
  parameterFinal?: Record<string, string | number>;
  catatan?: string;
  mode: "http" | "tool";
}): Promise<
  | {
      ok: true;
      alreadyDecided: boolean;
      decision: "setuju" | "ubah" | "tolak";
      action: PendingAction;
      audit: AuditLogEntry | null;
    }
  | { ok: false; code: string; status: number; error: string }
> {
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const actionRow = await findActionByIdForUpdate(
      tx,
      params.workspaceId,
      params.actionId,
    );
    if (!actionRow) {
      if (params.mode === "http") {
        throw new AppApiError(
          "ACTION_NOT_FOUND",
          `Usulan "${params.actionId}" tidak ditemukan.`,
          404,
        );
      }
      return {
        ok: false,
        code: "ACTION_NOT_FOUND",
        status: 404,
        error: `Usulan "${params.actionId}" tidak ditemukan.`,
      };
    }

    const baseParams =
      (actionRow.parameters as Record<string, string | number>) ?? {};
    const effectiveParams =
      params.decision === "ubah" && params.parameterFinal
        ? { ...baseParams, ...params.parameterFinal }
        : baseParams;

    const existingDecision = await findApprovalByActionId(tx, actionRow.id);
    if (existingDecision) {
      if (params.mode === "http") {
        throw new AppApiError(
          "ACTION_ALREADY_DECIDED",
          `Usulan "${actionRow.id}" sudah diputuskan sebelumnya.`,
          409,
        );
      }
      const sameDecision =
        existingDecision.decision === params.decision &&
        stableJsonEqual(existingDecision.finalParameters, effectiveParams);
      if (sameDecision) {
        return {
          ok: true,
          alreadyDecided: true,
          decision: existingDecision.decision as "setuju" | "ubah" | "tolak",
          action: mapPendingActionRow(actionRow),
          audit: null,
        };
      }
      return {
        ok: false,
        code: "ACTION_ALREADY_DECIDED",
        status: 409,
        error: `Usulan "${actionRow.id}" sudah diputuskan final.`,
      };
    }

    if (actionRow.status !== "diusulkan") {
      if (params.mode === "http") {
        throw new AppApiError(
          "ACTION_ALREADY_DECIDED",
          `Usulan "${actionRow.id}" sudah berstatus "${actionRow.status}".`,
          409,
        );
      }
      return {
        ok: false,
        code: "ACTION_ALREADY_DECIDED",
        status: 409,
        error: `Usulan "${actionRow.id}" sudah berstatus "${actionRow.status}".`,
      };
    }

    if (params.decision === "tolak") {
      await insertApprovalDecision(tx, {
        workspaceId: params.workspaceId,
        actionId: actionRow.id,
        decidedBy: params.actorId,
        decision: "tolak",
        finalParameters: effectiveParams,
        note: params.catatan,
      });
      const updated = await markActionStatus(
        tx,
        params.workspaceId,
        actionRow.id,
        {
          status: "ditolak",
          finalParameters: effectiveParams,
          note: params.catatan,
        },
      );
      const audit = await appendAuditLog(tx, {
        workspaceId: params.workspaceId,
        actor: "user",
        actorId: params.actorId,
        action: `Tolak usulan ${actionRow.kind}`,
        target: actionRow.target,
        beforeValue: { status: "diusulkan" },
        afterValue: { status: "ditolak", catatan: params.catatan ?? null },
        refActionId: actionRow.id,
      });
      return {
        ok: true,
        alreadyDecided: false,
        decision: "tolak",
        action: mapPendingActionRow(updated),
        audit,
      };
    }

    let beforeValue: unknown = null;
    let afterValue: unknown = null;
    let undoSnapshot: AuditLogEntry["undoSnapshot"] | null = null;

    if (actionRow.kind === "perbarui_tarif_potongan") {
      const nextRate = readNumericParam(effectiveParams, [
        "persen_potongan",
        "persenPotongan",
      ]);
      if (nextRate === null || nextRate < 0 || nextRate > 80) {
        if (params.mode === "http") {
          throw new AppApiError(
            "VALIDATION_ERROR",
            "Nilai tarif potongan harus berada di antara 0% sampai 80%.",
            400,
          );
        }
        return {
          ok: false,
          code: "VALIDATION_ERROR",
          status: 400,
          error: "Nilai tarif potongan harus berada di antara 0% sampai 80%.",
        };
      }
      const res = await updateFeeRulePercent(tx, params.workspaceId, nextRate);
      beforeValue = { persenPotongan: res.beforePercent };
      afterValue = { persenPotongan: res.afterPercent };
      undoSnapshot = {
        kind: "fee_rule",
        target: actionRow.target,
        previousValue: { persenPotongan: res.beforePercent },
      };
    } else if (actionRow.kind === "usulkan_harga_baru") {
      const nextPrice = readNumericParam(effectiveParams, [
        "harga_baru",
        "hargaJual",
        "harga_jual",
      ]);
      if (nextPrice === null || nextPrice <= 0) {
        if (params.mode === "http") {
          throw new AppApiError(
            "VALIDATION_ERROR",
            "Harga jual baru harus berupa angka positif.",
            400,
          );
        }
        return {
          ok: false,
          code: "VALIDATION_ERROR",
          status: 400,
          error: "Harga jual baru harus berupa angka positif.",
        };
      }
      const prod = await findProductByName(
        tx,
        params.workspaceId,
        actionRow.target,
      );
      if (!prod) {
        if (params.mode === "http") {
          throw new AppApiError(
            "VALIDATION_ERROR",
            `Produk "${actionRow.target}" tidak ditemukan di master produk.`,
            400,
          );
        }
        return {
          ok: false,
          code: "VALIDATION_ERROR",
          status: 400,
          error: `Produk "${actionRow.target}" tidak ditemukan di master produk.`,
        };
      }
      const res = await updateProductPrice(
        tx,
        params.workspaceId,
        prod.id,
        nextPrice,
      );
      beforeValue = { hargaJual: res.beforePrice };
      afterValue = { hargaJual: res.afterPrice };
      undoSnapshot = {
        kind: "product_price",
        target: actionRow.target,
        previousValue: { hargaJual: res.beforePrice },
      };
    } else {
      const content =
        typeof effectiveParams.ringkasan === "string" &&
        effectiveParams.ringkasan.trim()
          ? effectiveParams.ringkasan.trim()
          : actionRow.reason;
      const draft = await insertDraft(tx, {
        workspaceId: params.workspaceId,
        target: actionRow.target,
        content,
        sourceActionId: actionRow.id,
      });
      beforeValue = null;
      afterValue = { draftId: draft.id, isi: draft.content };
      undoSnapshot = {
        kind: "draft",
        target: actionRow.target,
        previousValue: { draftId: draft.id },
      };
    }

    await insertApprovalDecision(tx, {
      workspaceId: params.workspaceId,
      actionId: actionRow.id,
      decidedBy: params.actorId,
      decision: params.decision,
      finalParameters: effectiveParams,
      note: params.catatan,
    });

    const updated = await markActionStatus(
      tx,
      params.workspaceId,
      actionRow.id,
      {
        status: "diterapkan",
        finalParameters: effectiveParams,
        note: params.catatan,
        appliedAt: new Date(),
      },
    );

    const audit = await appendAuditLog(tx, {
      workspaceId: params.workspaceId,
      actor: "sistem",
      actorId: params.actorId,
      action: `Terapkan ${actionRow.kind} (${params.decision})`,
      target: actionRow.target,
      beforeValue,
      afterValue,
      refActionId: actionRow.id,
      undoSnapshot,
    });

    const recomputedWs = await recomputeAllInTx(
      tx,
      params.workspaceId,
      params.actorId,
    );
    await seedDefaultSuggestedActionsInTx(tx, recomputedWs);

    return {
      ok: true,
      alreadyDecided: false,
      decision: params.decision,
      action: mapPendingActionRow(updated),
      audit,
    };
  });
}

export async function undoAuditEntryService(params: {
  workspaceId: string;
  actorId: string;
  auditId: string;
}): Promise<{ undoLog: AuditLogEntry; recomputed: boolean }> {
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const entry = await findAuditById(tx, params.workspaceId, params.auditId);
    if (!entry) {
      throw new AppApiError(
        "AUDIT_NOT_FOUND",
        `Entri audit "${params.auditId}" tidak ditemukan.`,
        404,
      );
    }

    const snapshot = entry.undoSnapshot as AuditLogEntry["undoSnapshot"] | null;
    if (!snapshot) {
      throw new AppApiError(
        "AUDIT_NOT_UNDOABLE",
        "Entri audit ini tidak dapat dibatalkan.",
        400,
      );
    }

    const existingUndo = await findUndoOfAudit(tx, entry.id);
    if (existingUndo) {
      throw new AppApiError(
        "AUDIT_ALREADY_UNDONE",
        "Perubahan ini sudah pernah di-undo.",
        409,
      );
    }

    let beforeValue: unknown = null;
    let afterValue: unknown = null;
    let needsRecompute = false;

    if (snapshot.kind === "records") {
      const id = snapshot.target;
      const [ds] = await tx
        .select()
        .from(datasets)
        .where(
          and(
            eq(datasets.id, id),
            eq(datasets.workspaceId, params.workspaceId),
          ),
        );
      const rows = snapshot.previousValue.rows;
      if (!ds || ds.kind !== "records" || !Array.isArray(rows))
        throw new AppApiError(
          "AUDIT_NOT_UNDOABLE",
          "Arsip tidak dapat dipulihkan.",
          409,
        );
      // Restore without overwriting any subsequent user submissions.
      const [last] = await tx
        .select({
          next: sql<number>`coalesce(max(${datasetRows.rowIndex}),-1)+1`,
        })
        .from(datasetRows)
        .where(eq(datasetRows.datasetId, id));
      for (let i = 0; i < rows.length; i += 250)
        await tx.insert(datasetRows).values(
          rows.slice(i, i + 250).map((data, j) => ({
            workspaceId: params.workspaceId,
            datasetId: id,
            rowIndex: Number(last.next) + i + j,
            data,
          })),
        );
      await refreshRecords(tx, params.workspaceId, [id]);
      beforeValue = { rowCount: ds.rowCount };
      afterValue = { rowCount: ds.rowCount + rows.length };
    } else if (snapshot.kind === "fee_rule") {
      const fee = await getFeeRule(tx, params.workspaceId);
      const currentPct = fee ? toRupiahNumber(fee.feePercent) : 8;
      const prevPct = Number(snapshot.previousValue.persenPotongan ?? 8);
      await restoreFeeRulePercent(tx, params.workspaceId, prevPct);
      beforeValue = { persenPotongan: currentPct };
      afterValue = { persenPotongan: prevPct };
      needsRecompute = true;
    } else if (snapshot.kind === "product_price") {
      const prod = await findProductByName(
        tx,
        params.workspaceId,
        snapshot.target,
      );
      if (prod) {
        const currentPrice = toRupiahNumber(prod.salePrice);
        const prevPrice = Number(
          snapshot.previousValue.hargaJual ?? currentPrice,
        );
        await restoreProductPrice(tx, params.workspaceId, prod.id, prevPrice);
        beforeValue = { hargaJual: currentPrice };
        afterValue = { hargaJual: prevPrice };
        needsRecompute = true;
      }
    } else if (snapshot.kind === "draft") {
      const draftId = String(snapshot.previousValue.draftId ?? "");
      if (draftId) {
        await archiveDraft(tx, params.workspaceId, draftId);
        beforeValue = { draftId, archived: false };
        afterValue = { draftId, archived: true };
      }
    }

    const undoLog = await appendAuditLog(tx, {
      workspaceId: params.workspaceId,
      actor: "user",
      actorId: params.actorId,
      action: `Undo: ${entry.action}`,
      target: entry.target,
      beforeValue,
      afterValue,
      refActionId: entry.refActionId,
      undoOfAuditId: entry.id,
      undoSnapshot: null,
    });

    if (entry.refActionId) {
      const refAction = await findActionByIdForUpdate(
        tx,
        params.workspaceId,
        entry.refActionId,
      );
      if (refAction && refAction.status === "diterapkan") {
        await markActionStatus(tx, params.workspaceId, refAction.id, {
          status: "dibatalkan",
        });
      }
    }

    if (needsRecompute) {
      await recomputeAllInTx(tx, params.workspaceId, params.actorId);
    }

    return { undoLog, recomputed: needsRecompute };
  });
}