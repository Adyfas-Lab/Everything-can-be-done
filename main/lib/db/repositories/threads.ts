import { and, desc, eq } from "drizzle-orm";
import { threads, type ThreadRow } from "@/lib/db/schema";
import type { DbOrTx } from "./workspaces";

export async function createThread(
  db: DbOrTx,
  input: { workspaceId: string; title?: string },
): Promise<ThreadRow> {
  const now = new Date();
  const [row] = await db
    .insert(threads)
    .values({
      workspaceId: input.workspaceId,
      title: input.title?.trim() || "Percakapan Baru",
      status: "active",
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  return row;
}

export async function listThreadsByWorkspace(
  db: DbOrTx,
  workspaceId: string,
): Promise<ThreadRow[]> {
  return db
    .select()
    .from(threads)
    .where(eq(threads.workspaceId, workspaceId))
    .orderBy(desc(threads.updatedAt));
}

export async function getOwnedThread(
  db: DbOrTx,
  workspaceId: string,
  threadId: string,
): Promise<ThreadRow | null> {
  const [row] = await db
    .select()
    .from(threads)
    .where(and(eq(threads.workspaceId, workspaceId), eq(threads.id, threadId)))
    .limit(1);
  return row ?? null;
}

export async function touchThread(
  db: DbOrTx,
  threadId: string,
  patch?: { title?: string; status?: "active" | "archived" },
): Promise<void> {
  await db
    .update(threads)
    .set({
      ...(patch?.title ? { title: patch.title } : {}),
      ...(patch?.status ? { status: patch.status } : {}),
      updatedAt: new Date(),
    })
    .where(eq(threads.id, threadId));
}
