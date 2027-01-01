import { and, desc, eq } from "drizzle-orm";
import { AppApiError } from "@/lib/api-error";
import { isPgUniqueViolation, toIso } from "@/lib/db/mappers";
import { auditLogs, type AuditLogRow } from "@/lib/db/schema";
import type { AuditLogEntry } from "@/lib/analysis";
import type { DbOrTx, DbTx } from "./workspaces";

export function mapAuditLogRow(
  row: AuditLogRow,
  undoneAt?: string,
): AuditLogEntry {
  return {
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
    ...(undoneAt ? { undoneAt } : {}),
    createdAt: toIso(row.createdAt),
  };
}

export async function appendAuditLog(
  tx: DbTx,
  entry: {
    workspaceId: string;
    actor: "agen" | "user" | "sistem";
    actorId: string | null;
    action: string;
    target: string;
    beforeValue?: unknown;
    afterValue?: unknown;
    refActionId?: string | null;
    undoSnapshot?: AuditLogEntry["undoSnapshot"] | null;
    undoOfAuditId?: string | null;
  },
): Promise<AuditLogEntry> {
  try {
    const [row] = await tx
      .insert(auditLogs)
      .values({
        workspaceId: entry.workspaceId,
        actor: entry.actor,
        actorId: entry.actorId,
        action: entry.action,
        target: entry.target,
        beforeValue: entry.beforeValue ?? null,
        afterValue: entry.afterValue ?? null,
        refActionId: entry.refActionId ?? null,
        undoSnapshot: entry.undoSnapshot ?? null,
        undoOfAuditId: entry.undoOfAuditId ?? null,
      })
      .returning();

    return mapAuditLogRow(row);
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      throw new AppApiError(
        "AUDIT_ALREADY_UNDONE",
        "Perubahan audit ini sudah pernah di-undo.",
        409,
      );
    }
    throw err;
  }
}

export async function findAuditById(
  db: DbOrTx,
  workspaceId: string,
  auditId: string,
): Promise<AuditLogRow | null> {
  const [row] = await db
    .select()
    .from(auditLogs)
    .where(
      and(eq(auditLogs.workspaceId, workspaceId), eq(auditLogs.id, auditId)),
    )
    .limit(1);
  return row ?? null;
}

export async function findUndoOfAudit(
  db: DbOrTx,
  auditId: string,
): Promise<AuditLogRow | null> {
  const [row] = await db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.undoOfAuditId, auditId))
    .limit(1);
  return row ?? null;
}

export async function listAuditLogsByWorkspace(
  db: DbOrTx,
  workspaceId: string,
  limit = 200,
): Promise<AuditLogEntry[]> {
  const safeLimit = Math.max(1, Math.min(1000, Math.trunc(limit)));
  const rows = await db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.workspaceId, workspaceId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(safeLimit);

  const undoneById = new Map<string, string>();
  for (const r of rows) {
    if (r.undoOfAuditId) {
      undoneById.set(r.undoOfAuditId, toIso(r.createdAt));
    }
  }
  return rows.map((r) => mapAuditLogRow(r, undoneById.get(r.id)));
}
