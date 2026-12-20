import { and, eq, inArray, sql } from "drizzle-orm";
import { datasets, type DatasetRow } from "@/lib/db/schema";
import type { DbOrTx, DbTx } from "./workspaces";

export type DatasetKind =
  | "estimasi"
  | "rekonsiliasi"
  | "strategi_harga"
  | "ringkasan_eksekutif";

export async function deactivateActiveDatasets(
  tx: DbTx,
  workspaceId: string,
  kinds: DatasetKind[],
): Promise<void> {
  if (kinds.length === 0) return;
  await tx
    .update(datasets)
    .set({ isActive: false })
    .where(
      and(
        eq(datasets.workspaceId, workspaceId),
        inArray(datasets.kind, kinds),
        eq(datasets.isActive, true),
      ),
    );
}

export async function saveNewDatasetVersion(
  tx: DbTx,
  input: {
    workspaceId: string;
    kind: DatasetKind;
    parameters: Record<string, unknown>;
    payload: Record<string, unknown>;
    sourceFileIds: string[];
    createdBy: string | null;
  },
): Promise<DatasetRow> {
  const [maxRow] = await tx
    .select({
      maxVersion: sql<number>`coalesce(max(${datasets.version}), 0)`,
    })
    .from(datasets)
    .where(
      and(
        eq(datasets.workspaceId, input.workspaceId),
        eq(datasets.kind, input.kind),
      ),
    );

  const nextVersion = Number(maxRow?.maxVersion ?? 0) + 1;
  const now = new Date();
  const syncedPayload = {
    ...input.payload,
    versi: nextVersion,
    createdAt: now.toISOString(),
  };

  await deactivateActiveDatasets(tx, input.workspaceId, [input.kind]);

  const [inserted] = await tx
    .insert(datasets)
    .values({
      workspaceId: input.workspaceId,
      kind: input.kind,
      version: nextVersion,
      sourceFileIds: input.sourceFileIds,
      parameters: input.parameters,
      payload: syncedPayload,
      isActive: true,
      createdBy: input.createdBy,
      createdAt: now,
    })
    .returning();

  return inserted;
}

export async function listActiveDatasets(
  db: DbOrTx,
  workspaceId: string,
): Promise<DatasetRow[]> {
  return db
    .select()
    .from(datasets)
    .where(and(eq(datasets.workspaceId, workspaceId), eq(datasets.isActive, true)));
}
