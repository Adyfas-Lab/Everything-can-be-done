import { eq } from "drizzle-orm";
import { toolTraces } from "@/lib/db/schema";
import type { DbOrTx } from "./workspaces";

export async function insertRunningTrace(
  db: DbOrTx,
  input: {
    workspaceId: string;
    threadId: string;
    runId: string;
    traceId: string;
    toolName: string;
    argsSummary: string;
  },
): Promise<void> {
  await db.insert(toolTraces).values({
    workspaceId: input.workspaceId,
    threadId: input.threadId,
    runId: input.runId,
    traceId: input.traceId,
    toolName: input.toolName,
    argsSummary: (input.argsSummary || "-").slice(0, 120),
    status: "running",
    createdAt: new Date(),
  });
}

export async function finishTrace(
  db: DbOrTx,
  traceId: string,
  patch: {
    status: "ok" | "rejected" | "error";
    durationMs: number;
    resultSummary?: string;
    errorMessage?: string;
  },
): Promise<void> {
  await db
    .update(toolTraces)
    .set({
      status: patch.status,
      durationMs: Math.max(0, Math.round(patch.durationMs)),
      resultSummary: patch.resultSummary
        ? patch.resultSummary.slice(0, 300)
        : null,
      errorMessage: patch.errorMessage
        ? patch.errorMessage.slice(0, 500)
        : null,
      finishedAt: new Date(),
    })
    .where(eq(toolTraces.traceId, traceId));
}
