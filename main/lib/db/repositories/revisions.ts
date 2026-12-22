import { and, asc, eq, sql } from "drizzle-orm";
import { toIso } from "@/lib/db/mappers";
import { canvasRevisions, type CanvasRevisionRow } from "@/lib/db/schema";
import type { DbOrTx } from "./workspaces";

export type CanvasRevisionDto = {
  id: string;
  workspaceId: string;
  canvasId: string | null;
  revision: number;
  snapshot: Record<string, unknown>;
  actor: "agent" | "user" | "system";
  runId: string | null;
  createdAt: string;
};

function mapRevision(row: CanvasRevisionRow): CanvasRevisionDto {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    canvasId: row.canvasId ?? null,
    revision: row.revision,
    snapshot: (row.snapshot as Record<string, unknown>) ?? {},
    actor: row.actor as CanvasRevisionDto["actor"],
    runId: row.runId ?? null,
    createdAt: toIso(row.createdAt),
  };
}

export async function insertCanvasRevision(
  db: DbOrTx,
  input: {
    workspaceId: string;
    canvasId: string | null;
    snapshot: Record<string, unknown>;
    actor: "agent" | "user" | "system";
    runId?: string | null;
  },
): Promise<CanvasRevisionDto> {
  const [row] = await db
    .insert(canvasRevisions)
    .values({
      workspaceId: input.workspaceId,
      canvasId: input.canvasId,
      revision: sql`(select coalesce(max(${canvasRevisions.revision}), 0) + 1 from ${canvasRevisions} where ${canvasRevisions.workspaceId} = ${input.workspaceId})`,
      snapshot: input.snapshot,
      actor: input.actor,
      runId: input.runId ?? null,
      createdAt: new Date(),
    })
    .returning();

  return mapRevision(row);
}

export async function listCanvasRevisions(
  db: DbOrTx,
  workspaceId: string,
  canvasId?: string,
): Promise<CanvasRevisionDto[]> {
  const condition = canvasId
    ? and(
        eq(canvasRevisions.workspaceId, workspaceId),
        eq(canvasRevisions.canvasId, canvasId),
      )
    : eq(canvasRevisions.workspaceId, workspaceId);

  const rows = await db
    .select()
    .from(canvasRevisions)
    .where(condition)
    .orderBy(asc(canvasRevisions.revision));

  return rows.map(mapRevision);
}
