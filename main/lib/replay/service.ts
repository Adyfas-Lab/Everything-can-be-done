import { publicText } from "@/lib/tool-presentation";
import { eq, asc, and } from "drizzle-orm";
import { listThreadDatasets } from "@/lib/db/repositories/generic-datasets";
import { listThreadMessages } from "@/lib/db/repositories/messages";
import { listThreadRecipes } from "@/lib/db/repositories/recipes";
import { listCanvasRevisions } from "@/lib/db/repositories/revisions";
import type { DbOrTx } from "@/lib/db/repositories/workspaces";
import { toolTraces, userAnswers } from "@/lib/db/schema";
import { frameBase as canvases } from "@/lib/db/schema/datasets";

export type ReplaySnapshotResult = {
  threadId: string;
  workspaceId: string;
  llmCalls: 0;
  messages: Awaited<ReturnType<typeof listThreadMessages>>;
  datasets: Awaited<ReturnType<typeof listThreadDatasets>>;
  recipes: Awaited<ReturnType<typeof listThreadRecipes>>;
  answers: Array<{ questionId: string; field: string; answer: unknown; createdAt: string }>;
  traces: Array<{
    traceId: string;
    toolName: string;
    status: string;
    durationMs: number | null;
    resultSummary: string | null;
    createdAt: string;
  }>;
  revisions: Awaited<ReturnType<typeof listCanvasRevisions>>;
  finalCanvas: Record<string, unknown> | null;
};

// Reconstructs session state and final canvas solely from durable database records with zero LLM calls.
export async function replayThreadSession(
  db: DbOrTx,
  workspaceId: string,
  threadId: string,
): Promise<ReplaySnapshotResult> {
  const [messages, datasets, recipes, answersRows, traceRows, threadCanvases, allRevisions] =
    await Promise.all([
      listThreadMessages(db, workspaceId, threadId),
      listThreadDatasets(db, workspaceId, threadId),
      listThreadRecipes(db, workspaceId, threadId),
      db
        .select()
        .from(userAnswers)
        .where(and(eq(userAnswers.workspaceId, workspaceId), eq(userAnswers.threadId, threadId)))
        .orderBy(asc(userAnswers.createdAt)),
      db
        .select()
        .from(toolTraces)
        .where(and(eq(toolTraces.workspaceId, workspaceId), eq(toolTraces.threadId, threadId)))
        .orderBy(asc(toolTraces.createdAt)),
      db
        .select({ id: canvases.id })
        .from(canvases)
        .where(and(eq(canvases.workspaceId, workspaceId), eq(canvases.threadId, threadId))),
      listCanvasRevisions(db, workspaceId),
    ]);

  const threadCanvasIds = new Set(threadCanvases.map((c) => c.id));
  const revisions = allRevisions.filter(
    (rev) => rev.canvasId !== null && threadCanvasIds.has(rev.canvasId),
  );

  const finalRevision = revisions.length > 0 ? revisions[revisions.length - 1] : null;

  return {
    threadId,
    workspaceId,
    llmCalls: 0,
    messages,
    datasets,
    recipes,
    answers: answersRows.map((a) => ({
      questionId: a.questionId,
      field: a.field,
      answer: a.answer,
      createdAt: a.createdAt.toISOString(),
    })),
    traces: traceRows.map((t) => ({
      traceId: t.traceId,
      toolName: t.toolName,
      status: t.status,
      durationMs: t.durationMs,
      resultSummary: t.resultSummary
        ? publicText(t.resultSummary)
        : t.resultSummary,
      createdAt: t.createdAt.toISOString(),
    })),
    revisions,
    finalCanvas: finalRevision ? finalRevision.snapshot : null,
  };
}
