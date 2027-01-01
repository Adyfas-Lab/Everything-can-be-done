import { agentRuns } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { getThreadPendingInterrupts } from "@/lib/agent";
import { getCheckpointer } from "@/lib/agent/checkpointer";
import { clearThreadQueryCache } from "@/lib/agent/snapshot";
import { latestFollowup } from "@/lib/db/repositories/runs";
import { z } from "zod";
import { apiErrorToResponse, AppApiError } from "@/lib/api-error";
import { checkSameOrigin, requireUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { toIso } from "@/lib/db/mappers";
import { listThreadMessages } from "@/lib/db/repositories/messages";
import {
  deleteOwnedThread,
  getOwnedThread,
} from "@/lib/db/repositories/threads";
import { resolveAccountContext } from "@/lib/db/services/account";

const ThreadIdSchema = z.string().uuid();

export async function GET(
  request: Request,
  context: { params: Promise<{ threadId: string }> },
) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const requestedWorkspaceId =
      searchParams.get("workspaceId")?.trim() || undefined;
    const account = await resolveAccountContext(user, requestedWorkspaceId);
    const { threadId } = await context.params;
    const parsedId = ThreadIdSchema.safeParse(threadId);
    if (!parsedId.success) {
      throw new AppApiError("VALIDATION_ERROR", "Invalid threadId.", 400);
    }

    const db = getDb();
    const thread = await getOwnedThread(db, account.workspaceId, parsedId.data);
    if (!thread) {
      throw new AppApiError("THREAD_NOT_FOUND", "Conversation not found.", 404);
    }
    const messages = await listThreadMessages(
      db,
      account.workspaceId,
      thread.id,
    );

    const runs = await db
      .select({
        id: agentRuns.id,
        metrics: agentRuns.metrics,
        input_tokens: agentRuns.tokensIn,
        output_tokens: agentRuns.tokensOut,
        startedAt: agentRuns.startedAt,
      })
      .from(agentRuns)
      .where(
        and(eq(agentRuns.threadId, thread.id), eq(agentRuns.userId, user.id)),
      );
    const history = [
      ...messages,
      ...runs.flatMap((r) => {
        const plan = (r.metrics as { plan?: unknown }).plan;
        if (!Array.isArray(plan) || !plan.length) return [];
        const first = messages.find((m) => m.runId === r.id);
        return [
          {
            id: "plan-" + r.id,
            role: "assistant",
            content: "",
            plan,
            createdAt:
              first?.role === "user" || first?.role === "decision"
                ? first.createdAt
                : r.startedAt.toISOString(),
          },
        ];
      }),
    ].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return Response.json(
      {
        thread: {
          id: thread.id,
          workspaceId: thread.workspaceId,
          title: thread.title,
          status: thread.status,
          createdAt: toIso(thread.createdAt),
          updatedAt: toIso(thread.updatedAt),
        },
        messages: history,
        tokenRuns: Object.fromEntries(
          runs.map(({ id, input_tokens, output_tokens }) => [
            id,
            { input_tokens, output_tokens },
          ]),
        ),
        recordDecision:
          (await getThreadPendingInterrupts(thread.id))[0] ?? null,
        followup: await latestFollowup(db, thread.id, user.id),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return apiErrorToResponse(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ threadId: string }> },
) {
  try {
    checkSameOrigin(request);
    const user = await requireUser();
    const account = await resolveAccountContext(user);
    const { threadId } = await context.params;
    const parsedId = ThreadIdSchema.safeParse(threadId);
    if (!parsedId.success) {
      throw new AppApiError("VALIDATION_ERROR", "Invalid threadId.", 400);
    }
    const deleted = await getDb().transaction(async (tx) => {
      const [running] = await tx
        .select({ id: agentRuns.id })
        .from(agentRuns)
        .where(
          and(
            eq(agentRuns.workspaceId, account.workspaceId),
            eq(agentRuns.threadId, parsedId.data),
            eq(agentRuns.status, "running"),
          ),
        )
        .limit(1);
      if (running) {
        throw new AppApiError(
          "RUN_IN_PROGRESS",
          "Percakapan masih memproses analisis. Tunggu hingga selesai sebelum menghapus.",
          409,
        );
      }
      return deleteOwnedThread(tx, account.workspaceId, parsedId.data);
    });
    if (!deleted) {
      throw new AppApiError("THREAD_NOT_FOUND", "Conversation not found.", 404);
    }
    try {
      clearThreadQueryCache(parsedId.data);
    } catch (err) {
      console.warn("[THREAD_CACHE_CLEAR_FAILED]", {
        threadId: parsedId.data,
        reason: err instanceof Error ? err.message : "unknown",
      });
    }
    await getCheckpointer()
      .deleteThread(parsedId.data)
      .catch((err) => {
        console.warn("[THREAD_CHECKPOINTER_DELETE_FAILED]", {
          threadId: parsedId.data,
          reason: err instanceof Error ? err.message : "unknown",
        });
      });
    return Response.json({ ok: true, id: parsedId.data });
  } catch (err) {
    return apiErrorToResponse(err);
  }
}
