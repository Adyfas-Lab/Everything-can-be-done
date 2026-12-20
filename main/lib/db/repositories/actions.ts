import { and, desc, eq, sql } from "drizzle-orm";
import { toIso } from "@/lib/db/mappers";
import {
  pendingActions,
  type PendingActionRow,
} from "@/lib/db/schema";
import type { ActionJenis, PendingAction } from "@/lib/analysis";
import type { DbOrTx, DbTx } from "./workspaces";

export function mapPendingActionRow(row: PendingActionRow): PendingAction {
  return {
    id: row.id,
    jenis: row.kind as ActionJenis,
    target: row.target,
    parameter: (row.parameters as Record<string, string | number>) ?? {},
    ...(row.finalParameters
      ? {
          parameterFinal: row.finalParameters as Record<string, string | number>,
        }
      : {}),
    alasan: row.reason,
    bukti: (row.evidence as Record<string, string | number>) ?? {},
    preview: row.preview,
    status: row.status as PendingAction["status"],
    ...(row.note ? { catatan: row.note } : {}),
    createdAt: toIso(row.createdAt),
    ...(row.appliedAt ? { appliedAt: toIso(row.appliedAt) } : {}),
  };
}

export async function createOpenPendingAction(
  tx: DbTx,
  input: {
    workspaceId: string;
    threadId?: string | null;
    kind: ActionJenis;
    target: string;
    parameters: Record<string, string | number>;
    reason: string;
    evidence: Record<string, string | number>;
    preview: string;
  },
): Promise<{ action: PendingAction; existing: boolean }> {
  const now = new Date();
  const [inserted] = await tx
    .insert(pendingActions)
    .values({
      workspaceId: input.workspaceId,
      threadId: input.threadId ?? null,
      kind: input.kind,
      target: input.target,
      parameters: input.parameters,
      reason: input.reason,
      evidence: input.evidence,
      preview: input.preview,
      status: "diusulkan",
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing({
      target: [
        pendingActions.workspaceId,
        pendingActions.kind,
        pendingActions.target,
      ],
      where: sql`${pendingActions.status} = 'diusulkan'`,
    })
    .returning();

  if (inserted) {
    return { action: mapPendingActionRow(inserted), existing: false };
  }

  const [existing] = await tx
    .select()
    .from(pendingActions)
    .where(
      and(
        eq(pendingActions.workspaceId, input.workspaceId),
        eq(pendingActions.kind, input.kind),
        eq(pendingActions.target, input.target),
        eq(pendingActions.status, "diusulkan"),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new Error("Gagal membuat atau mengambil usulan tindakan terbuka.");
  }

  return { action: mapPendingActionRow(existing), existing: true };
}

export async function findActionById(
  db: DbOrTx,
  workspaceId: string,
  actionId: string,
): Promise<PendingActionRow | null> {
  const [row] = await db
    .select()
    .from(pendingActions)
    .where(
      and(
        eq(pendingActions.workspaceId, workspaceId),
        eq(pendingActions.id, actionId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function findActionByIdForUpdate(
  tx: DbTx,
  workspaceId: string,
  actionId: string,
): Promise<PendingActionRow | null> {
  const [row] = await tx
    .select()
    .from(pendingActions)
    .where(
      and(
        eq(pendingActions.workspaceId, workspaceId),
        eq(pendingActions.id, actionId),
      ),
    )
    .for("update")
    .limit(1);
  return row ?? null;
}

export async function listActionsByWorkspace(
  db: DbOrTx,
  workspaceId: string,
): Promise<PendingAction[]> {
  const rows = await db
    .select()
    .from(pendingActions)
    .where(eq(pendingActions.workspaceId, workspaceId))
    .orderBy(desc(pendingActions.createdAt));
  return rows.map(mapPendingActionRow);
}

export async function markActionStatus(
  tx: DbTx,
  workspaceId: string,
  actionId: string,
  patch: {
    status: "diterapkan" | "ditolak" | "dibatalkan";
    finalParameters?: Record<string, string | number>;
    note?: string;
    appliedAt?: Date;
  },
): Promise<PendingActionRow> {
  const [updated] = await tx
    .update(pendingActions)
    .set({
      status: patch.status,
      ...(patch.finalParameters !== undefined
        ? { finalParameters: patch.finalParameters }
        : {}),
      ...(patch.note !== undefined ? { note: patch.note } : {}),
      ...(patch.appliedAt !== undefined ? { appliedAt: patch.appliedAt } : {}),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(pendingActions.workspaceId, workspaceId),
        eq(pendingActions.id, actionId),
      ),
    )
    .returning();
  return updated;
}

export async function cancelAllOpenActions(
  tx: DbTx,
  workspaceId: string,
): Promise<number> {
  const updated = await tx
    .update(pendingActions)
    .set({
      status: "dibatalkan",
      note: "Dibatalkan karena mapping ulang data penjualan.",
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(pendingActions.workspaceId, workspaceId),
        eq(pendingActions.status, "diusulkan"),
      ),
    )
    .returning({ id: pendingActions.id });
  return updated.length;
}
