import { eq, sql } from "drizzle-orm";
import { AppApiError } from "@/lib/api-error";
import { isPgUniqueViolation } from "@/lib/db/mappers";
import { agentRuns, type AgentRunRow } from "@/lib/db/schema";
import type { DbOrTx } from "./workspaces";

export type AgentRunStatus =
  | "running"
  | "completed"
  | "interrupted"
  | "partial"
  | "failed"
  | "quota_exceeded"
  | "cancelled";

export async function startAgentRun(
  db: DbOrTx,
  input: {
    workspaceId: string;
    threadId: string;
    userId: string;
    mode: "message" | "resume";
    model: string | null;
  },
): Promise<AgentRunRow> {
  try {
    const [row] = await db
      .insert(agentRuns)
      .values({
        workspaceId: input.workspaceId,
        threadId: input.threadId,
        userId: input.userId,
        mode: input.mode,
        model: input.model,
        status: "running",
        tokensIn: 0,
        tokensOut: 0,
        startedAt: new Date(),
      })
      .returning();
    return row;
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      throw new AppApiError(
        "RUN_IN_PROGRESS",
        "Percakapan ini masih memproses permintaan sebelumnya.",
        409,
      );
    }
    throw err;
  }
}

export async function addRunUsageTokens(
  db: DbOrTx,
  runId: string,
  delta: { tokensIn: number; tokensOut: number },
): Promise<void> {
  const inDelta = Math.max(0, Math.round(delta.tokensIn));
  const outDelta = Math.max(0, Math.round(delta.tokensOut));
  await db
    .update(agentRuns)
    .set({
      tokensIn: sql`${agentRuns.tokensIn} + ${inDelta}`,
      tokensOut: sql`${agentRuns.tokensOut} + ${outDelta}`,
    })
    .where(eq(agentRuns.id, runId));
}

export async function finishAgentRun(
  db: DbOrTx,
  runId: string,
  patch: {
    status: AgentRunStatus;
    tokensIn?: number;
    tokensOut?: number;
    metrics?: Record<string, unknown>;
    errorCode?: string;
    errorMessage?: string;
  },
): Promise<void> {
  const truncatedError = patch.errorMessage
    ? patch.errorMessage.slice(0, 500)
    : null;

  await db
    .update(agentRuns)
    .set({
      status: patch.status,
      ...(patch.tokensIn !== undefined
        ? { tokensIn: Math.max(0, Math.round(patch.tokensIn)) }
        : {}),
      ...(patch.tokensOut !== undefined
        ? { tokensOut: Math.max(0, Math.round(patch.tokensOut)) }
        : {}),
      ...(patch.metrics !== undefined ? { metrics: patch.metrics } : {}),
      errorCode: patch.errorCode ?? null,
      errorMessage: truncatedError,
      finishedAt: new Date(),
    })
    .where(eq(agentRuns.id, runId));
}
