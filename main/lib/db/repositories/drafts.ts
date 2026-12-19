import { and, eq } from "drizzle-orm";
import { drafts, type DraftRow } from "@/lib/db/schema";
import type { DbTx } from "./workspaces";

export async function insertDraft(
  tx: DbTx,
  input: {
    workspaceId: string;
    target: string;
    content: string;
    sourceActionId?: string | null;
  },
): Promise<DraftRow> {
  const now = new Date();
  const [row] = await tx
    .insert(drafts)
    .values({
      workspaceId: input.workspaceId,
      target: input.target,
      content: input.content,
      archived: false,
      sourceActionId: input.sourceActionId ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  return row;
}

export async function archiveDraft(
  tx: DbTx,
  workspaceId: string,
  draftId: string,
): Promise<void> {
  await tx
    .update(drafts)
    .set({ archived: true, updatedAt: new Date() })
    .where(and(eq(drafts.workspaceId, workspaceId), eq(drafts.id, draftId)));
}
