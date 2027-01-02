import { and, desc, eq, sql } from "drizzle-orm";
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
    followup?: Followup;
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
        metrics: input.followup
          ? { parentRunId: input.followup.runId, action: input.followup.action }
          : {},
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
    .where(and(eq(agentRuns.id, runId), eq(agentRuns.status, "running")));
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
      ...(patch.metrics !== undefined
        ? {
            metrics: sql`${agentRuns.metrics} || ${JSON.stringify(patch.metrics)}::jsonb`,
          }
        : {}),
      errorCode: patch.errorCode ?? null,
      errorMessage: truncatedError,
      finishedAt: new Date(),
    })
    .where(eq(agentRuns.id, runId));
}

export type Followup = { runId: string; action: "continue" | "retry" };
export function availableFollowup(
  row?: Pick<AgentRunRow, "id" | "status" | "metrics">,
): Followup | null {
  if (!row || (row.metrics as { resolution?: string })?.resolution) return null;
  if (row.status !== "partial" && row.status !== "failed") return null;
  return {
    runId: row.id,
    action: row.status === "partial" ? "continue" : "retry",
  };
}

export async function latestFollowup(
  db: DbOrTx,
  threadId: string,
  userId: string,
) {
  const [row] = await db
    .select()
    .from(agentRuns)
    .where(and(eq(agentRuns.threadId, threadId), eq(agentRuns.userId, userId)))
    .orderBy(desc(agentRuns.startedAt))
    .limit(1);
  return availableFollowup(row);
}

// A second click must not consume a quota slot or create a second child run.
export async function resolveFollowup(
  db: DbOrTx,
  threadId: string,
  userId: string,
  choice: { runId: string; action: "continue" | "retry" | "dismiss" },
) {
  await db.execute(sql`select pg_advisory_xact_lock(hashtext(${threadId}))`);
  const current = await latestFollowup(db, threadId, userId);
  if (
    !current ||
    choice.runId !== current.runId ||
    (choice.action !== "dismiss" && current.action !== choice.action)
  )
    throw new AppApiError(
      "ACTION_ALREADY_DECIDED",
      "Keputusan ini sudah tidak tersedia. Muat ulang percakapan.",
      409,
    );
  await db
    .update(agentRuns)
    .set({
      metrics: sql`${agentRuns.metrics} || jsonb_build_object('resolution',${choice.action}::text)`,
    })
    .where(eq(agentRuns.id, current.runId));
}

export function keepRunAlive(db: DbOrTx, id: string) {
  const timer = setInterval(() => {
    void db
      .execute(
        sql`update agent_runs set heartbeat_at=now() where id=${id} and status='running'`,
      )
      .catch(() => console.warn("Gagal memperbarui waktu aktivitas analisis"));
  }, 60_000);
  return () => clearInterval(timer);
}
