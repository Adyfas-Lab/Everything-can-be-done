import { readJsonBodyWithLimit } from "@/app/api/_lib/body";
import { safeFailure } from "@/lib/tool-presentation";
import { missingSchema, schemaNotice } from "@/lib/api-error";
import { z } from "zod";
import {
  ResumePayloadSchema,
  getAgentModelName,
  getThreadPendingInterrupts,
  hasLlmCredentials,
  invokeAgent,
  normalizeResumePayload,
  resumeAgent,
} from "@/lib/agent";
import { AppApiError, apiErrorToResponse, jsonError } from "@/lib/api-error";
import { checkSameOrigin, requireUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { findActionById } from "@/lib/db/repositories/actions";
import { finishAgentRun, startAgentRun } from "@/lib/db/repositories/runs";
import {
  createThread,
  getOwnedThread,
  touchThread,
} from "@/lib/db/repositories/threads";
import { resolveAccountContext } from "@/lib/db/services/account";
import {
  QuotaError,
  createDbQuotaManager,
  isTokenLimiterEnabled,
  preFlightCheckAndIncrementRun,
} from "@/lib/quota";

const MAX_AGENT_BODY_BYTES = 64 * 1024;
const RUN_TIMEOUT_MS = Number(process.env.RUN_TIMEOUT_MS) || 90_000;

const InvokeSchema = z.object({
  threadId: z.string().uuid().optional(),
  workspaceId: z.string().min(1).optional(),
  message: z.string().trim().min(1).max(8000),
  selection: z.array(z.string().uuid()).max(50).optional(),
});

const ResumeSchema = z.object({
  threadId: z.string().uuid(),
  workspaceId: z.string().min(1).optional(),
  resume: ResumePayloadSchema,
});

const RequestSchema = z.union([InvokeSchema, ResumeSchema]);

export async function GET() {
  const isLlm = hasLlmCredentials();
  return Response.json({
    status: "ok",
    engine: "@langchain/langgraph",
    mode: isLlm ? "llm" : "mock",
  });
}

export async function POST(request: Request) {
  try {
    checkSameOrigin(request);
  } catch (err) {
    return apiErrorToResponse(err);
  }

  const rawBody = await readJsonBodyWithLimit(request, MAX_AGENT_BODY_BYTES);
  if (!rawBody.ok) {
    return rawBody.response;
  }

  const parsed = RequestSchema.safeParse(rawBody.data);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Invalid payload.",
      400,
      parsed.error.flatten(),
    );
  }

  const db = getDb();
  let runId: string | null = null;
  let threadId: string | null = null;
  let finished = false;

  try {
    const user = await requireUser();
    const context = await resolveAccountContext(user, parsed.data.workspaceId);
    const isLlmMode = hasLlmCredentials();
    const modelName = isLlmMode ? getAgentModelName() : null;
    const limiterEnabled = isTokenLimiterEnabled();
    const quotaManager = limiterEnabled ? createDbQuotaManager() : undefined;
    let mode: "message" | "resume" =
      "message" in parsed.data ? "message" : "resume";

    let normalizedResume: unknown;

    if (mode === "message" && "message" in parsed.data) {
      if (parsed.data.threadId) {
        const owned = await getOwnedThread(
          db,
          context.workspaceId,
          parsed.data.threadId,
        );
        if (!owned) {
          throw new AppApiError(
            "THREAD_NOT_FOUND",
            "Conversation not found.",
            404,
          );
        }
        threadId = owned.id;

        const pendingInterrupts = await getThreadPendingInterrupts(threadId);
        if (
          pendingInterrupts.some(
            (p) =>
              (p as { kind?: string })?.kind === "approval" ||
              (p as { decision_id?: string })?.decision_id?.startsWith(
                "source:",
              ) ||
              (p as { decision_id?: string })?.decision_id?.startsWith(
                "records:",
              ),
          )
        )
          throw new AppApiError(
            "APPROVAL_REQUIRED",
            "Gunakan tombol keputusan yang tersedia di percakapan.",
            409,
          );
        if (pendingInterrupts.length > 0) {
          mode = "resume";
          normalizedResume = { answer: parsed.data.message };
        }
      } else {
        const created = await createThread(db, {
          workspaceId: context.workspaceId,
        });
        threadId = created.id;
      }
    } else if ("resume" in parsed.data) {
      const owned = await getOwnedThread(
        db,
        context.workspaceId,
        parsed.data.threadId,
      );
      if (!owned) {
        throw new AppApiError(
          "THREAD_NOT_FOUND",
          "Conversation not found.",
          404,
        );
      }
      threadId = owned.id;

      if (
        parsed.data.resume.kind === "approval" &&
        parsed.data.resume.action_id
      ) {
        const action = await findActionById(
          db,
          context.workspaceId,
          parsed.data.resume.action_id,
        );
        if (!action) {
          throw new AppApiError(
            "ACTION_NOT_FOUND",
            "Action proposal not found.",
            404,
          );
        }
      }

      const pendingInterrupts = await getThreadPendingInterrupts(threadId);
      normalizedResume = normalizeResumePayload(
        parsed.data.resume,
        pendingInterrupts,
      );
    }

    const runRow = await db.transaction(async (tx) => {
      if (limiterEnabled) {
        await preFlightCheckAndIncrementRun({
          userId: user.id,
          isLlmMode,
          manager: createDbQuotaManager(tx),
        });
      } else if (!context.limits.isActive) {
        throw new AppApiError("ACCOUNT_INACTIVE", "Account is inactive.", 403);
      }

      return startAgentRun(tx, {
        workspaceId: context.workspaceId,
        threadId: threadId!,
        userId: user.id,
        mode,
        model: modelName,
      });
    });
    runId = runRow.id;

    const runAbort = new AbortController();
    const onRequestAbort = () => runAbort.abort(request.signal.reason);
    if (request.signal.aborted) {
      runAbort.abort(request.signal.reason);
    } else {
      request.signal.addEventListener("abort", onRequestAbort, { once: true });
    }
    let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
    const timeoutError = new AppApiError(
      "RUN_TIMEOUT",
      `Proses menjalankan agen melewati batas waktu ${Math.round(RUN_TIMEOUT_MS / 1000)} detik.`,
      504,
    );

    const agentPromise =
      mode === "message" && "message" in parsed.data
        ? invokeAgent({
            runId,
            userId: user.id,
            quotaManager,
            threadId: threadId!,
            workspaceId: context.workspaceId,
            message: parsed.data.message,
            selection: parsed.data.selection,
            signal: runAbort.signal,
          })
        : resumeAgent({
            runId,
            userId: user.id,
            quotaManager,
            threadId: threadId!,
            workspaceId: context.workspaceId,
            resume: normalizedResume,
            signal: runAbort.signal,
          });

    const result = await Promise.race([
      agentPromise,
      new Promise<never>((_, reject) => {
        timeoutTimer = setTimeout(() => {
          runAbort.abort(timeoutError);
          reject(timeoutError);
        }, RUN_TIMEOUT_MS);
      }),
    ]).finally(() => {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      request.signal.removeEventListener("abort", onRequestAbort);
    });

    const runErrorCode = result.errorCode ?? result.budgetCode;
    await finishAgentRun(db, runId, {
      status: result.status,
      tokensIn: result.usage.input_tokens,
      tokensOut: result.usage.output_tokens,
      metrics: result.metrics as unknown as Record<string, unknown>,
      ...(result.status === "partial" && runErrorCode
        ? {
            errorCode: runErrorCode,
            errorMessage: result.budgetReason ?? undefined,
          }
        : {}),
    });
    finished = true;
    await touchThread(db, threadId!).catch(() => {});

    return Response.json({
      threadId: result.threadId,
      workspaceId: result.workspaceId,
      runId: result.runId,
      mode: result.mode,
      status: result.status,
      reply: result.reply,
      plan: result.plan,
      usage: result.usage,
      metrics: result.metrics,
      interrupted: result.interrupted,
      interrupts: result.interrupts,
      budgetCode: result.budgetCode,
      budgetReason: result.budgetReason,
      errorCode: result.errorCode,
    });
  } catch (err) {
    if (runId && !finished) {
      const isQuota = err instanceof QuotaError;
      const status = isQuota ? "quota_exceeded" : "failed";
      const errorCode =
        err instanceof AppApiError ? err.code : "AGENT_RUN_ERROR";
      const errorMessage = missingSchema(err) ? schemaNotice : safeFailure;
      await finishAgentRun(db, runId, {
        status,
        errorCode,
        errorMessage,
      }).catch(() => {});
      if (threadId) {
        await touchThread(db, threadId).catch(() => {});
      }
    }
    return apiErrorToResponse(err);
  }
}