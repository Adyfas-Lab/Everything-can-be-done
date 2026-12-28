import { publicText } from "@/lib/tool-presentation";
import { and, asc, desc, eq } from "drizzle-orm";
import { toIso } from "@/lib/db/mappers";
import { messages, type MessageRow } from "@/lib/db/schema";
import type { DbOrTx } from "./workspaces";

export type ThreadMessageDto = {
  id: string;
  workspaceId: string;
  threadId: string;
  runId: string | null;
  role: "user" | "assistant" | "system" | "decision";
  content: string;
  attachments: unknown[];
  createdAt: string;
};

function mapMessage(row: MessageRow): ThreadMessageDto {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    threadId: row.threadId,
    runId: row.runId ?? null,
    role: row.role as ThreadMessageDto["role"],
    content: row.role === "assistant" ? publicText(row.content) : row.content,
    attachments: (row.attachments as unknown[]) ?? [],
    createdAt: toIso(row.createdAt),
  };
}

export async function insertThreadMessage(
  db: DbOrTx,
  input: {
    workspaceId: string;
    threadId: string;
    runId?: string | null;
    role: "user" | "assistant" | "system" | "decision";
    content: string;
    attachments?: unknown[];
  },
): Promise<ThreadMessageDto> {
  const [row] = await db
    .insert(messages)
    .values({
      workspaceId: input.workspaceId,
      threadId: input.threadId,
      runId: input.runId ?? null,
      role: input.role,
      content: input.content,
      attachments: input.attachments ?? [],
      createdAt: new Date(),
    })
    .returning();

  return mapMessage(row);
}

export async function listThreadMessages(
  db: DbOrTx,
  workspaceId: string,
  threadId: string,
  limit?: number,
): Promise<ThreadMessageDto[]> {
  if (limit !== undefined) {
    const recent = await db
      .select()
      .from(messages)
      .where(and(eq(messages.workspaceId, workspaceId), eq(messages.threadId, threadId)))
      .orderBy(desc(messages.createdAt))
      .limit(limit);
    return recent.reverse().map(mapMessage);
  }

  const all = await db
    .select()
    .from(messages)
    .where(and(eq(messages.workspaceId, workspaceId), eq(messages.threadId, threadId)))
    .orderBy(asc(messages.createdAt));

  return all.map(mapMessage);
}
