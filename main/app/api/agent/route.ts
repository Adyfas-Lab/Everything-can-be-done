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
import {
  AppApiError,
  apiErrorToResponse,
  jsonError,
} from "@/lib/api-error";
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

const InvokeSchema = z.object({
  threadId: z.string().uuid().optional(),
  workspaceId: z.string().min(1).optional(),
  message: z.string().trim().min(1),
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
    ...(isLlm ? { model: getAgentModelName() } : {}),
  });
}

export async function POST(request: Request) {
  try {
    checkSameOrigin(request);
  } catch (err) {
    return apiErrorToResponse(err);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Body JSON tidak valid.", 400);
  }

  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Payload tidak valid.",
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
    const mode = "message" in parsed.data ? "message" : "resume";

    let normalizedResume: unknown;

    if (mode === "message") {
      if (parsed.data.threadId) {
        const owned = await getOwnedThread(
          db,
          context.workspaceId,
          parsed.data.threadId,
        );
        if (!owned) {
          throw new AppApiError(
            "THREAD_NOT_FOUND",
            "Percakapan tidak ditemukan.",
            404,
          );
        }
        threadId = owned.id;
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
          "Percakapan tidak ditemukan.",
          404,
        );
      }
      threadId = owned.id;

      if (parsed.data.resume.kind === "approval") {
        const action = await findActionById(
          db,
          context.workspaceId,
          parsed.data.resume.action_id,
        );
        if (!action) {
          throw new AppApiError(
            "ACTION_NOT_FOUND",
            "Usulan tindakan tidak ditemukan.",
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

    if (quotaManager) {
      await preFlightCheckAndIncrementRun({
        userId: user.id,
        isLlmMode,
        manager: quotaManager,
      });
    } else if (!context.limits.isActive) {
      throw new AppApiError(
        "ACCOUNT_INACTIVE",
        "Akun tidak aktif. Hubungi admin untuk mengaktifkan kembali.",
        403,
      );
    }

    const runRow = await startAgentRun(db, {
      workspaceId: context.workspaceId,
      threadId: threadId!,
      userId: user.id,
      mode,
      model: modelName,
    });
    runId = runRow.id;

    const result =
      "message" in parsed.data
        ? await invokeAgent({
            runId,
            userId: user.id,
            quotaManager,
            threadId: threadId!,
            workspaceId: context.workspaceId,
            message: parsed.data.message,
          })
        : await resumeAgent({
            runId,
            userId: user.id,
            quotaManager,
            threadId: threadId!,
            workspaceId: context.workspaceId,
            resume: normalizedResume,
          });

    await finishAgentRun(db, runId, {
      status: result.interrupted ? "interrupted" : "completed",
      tokensIn: result.usage.input_tokens,
      tokensOut: result.usage.output_tokens,
    });
    finished = true;
    await touchThread(db, threadId!).catch(() => {});

    return Response.json(result);
  } catch (err) {
    if (runId && !finished) {
      const isQuota = err instanceof QuotaError;
      const status = isQuota ? "quota_exceeded" : "failed";
      const errorCode =
        err instanceof AppApiError ? err.code : "AGENT_RUN_ERROR";
      const errorMessage =
        err instanceof Error ? err.message : "Terjadi kesalahan pada agen.";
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
