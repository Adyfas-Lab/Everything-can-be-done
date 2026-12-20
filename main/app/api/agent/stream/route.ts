import { z } from "zod";
import {
  ResumePayloadSchema,
  getAgentModelName,
  getThreadPendingInterrupts,
  hasLlmCredentials,
  invokeAgent,
  normalizeResumePayload,
  resumeAgent,
  type AgentSseEvent,
} from "@/lib/agent";
import {
  AppApiError,
  apiErrorToResponse,
  isDbConnectionError,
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

function encodeSseFrame(ev: AgentSseEvent): Uint8Array {
  const payload = `event: ${ev.event}\ndata: ${JSON.stringify(ev.data)}\n\n`;
  return new TextEncoder().encode(payload);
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

  const payload = parsed.data;
  const isLlmMode = hasLlmCredentials();
  const modelName = isLlmMode ? getAgentModelName() : null;
  const limiterEnabled = isTokenLimiterEnabled();
  const quotaManager = limiterEnabled ? createDbQuotaManager() : undefined;
  const db = getDb();
  const runMode = "message" in payload ? "message" : "resume";

  let userId: string;
  let workspaceId: string;
  let threadId: string;
  let runId: string;
  let normalizedResume: unknown;

  try {
    const user = await requireUser();
    const context = await resolveAccountContext(user, payload.workspaceId);
    userId = user.id;
    workspaceId = context.workspaceId;

    if (runMode === "message") {
      if (payload.threadId) {
        const owned = await getOwnedThread(db, workspaceId, payload.threadId);
        if (!owned) {
          throw new AppApiError(
            "THREAD_NOT_FOUND",
            "Percakapan tidak ditemukan.",
            404,
          );
        }
        threadId = owned.id;
      } else {
        const created = await createThread(db, { workspaceId });
        threadId = created.id;
      }
    } else if ("resume" in payload) {
      const owned = await getOwnedThread(db, workspaceId, payload.threadId);
      if (!owned) {
        throw new AppApiError(
          "THREAD_NOT_FOUND",
          "Percakapan tidak ditemukan.",
          404,
        );
      }
      threadId = owned.id;

      if (payload.resume.kind === "approval") {
        const action = await findActionById(
          db,
          workspaceId,
          payload.resume.action_id,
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
        payload.resume,
        pendingInterrupts,
      );
    } else {
      throw new AppApiError("VALIDATION_ERROR", "Payload tidak valid.", 400);
    }

    if (quotaManager) {
      await preFlightCheckAndIncrementRun({
        userId,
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
      workspaceId,
      threadId,
      userId,
      mode: runMode,
      model: modelName,
    });
    runId = runRow.id;
  } catch (err) {
    return apiErrorToResponse(err);
  }

  const mode = isLlmMode ? "llm" : "mock";

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      let runTotal = { input_tokens: 0, output_tokens: 0, total_tokens: 0 };
      let finalStatus: "completed" | "interrupted" | "failed" | "quota_exceeded" =
        "failed";
      let finalErrorCode: string | undefined;
      let finalErrorMessage: string | undefined;

      const send = (ev: AgentSseEvent) => {
        if (closed) return;
        if (ev.event === "usage_updated") {
          runTotal = ev.data.run_total;
        }
        try {
          controller.enqueue(encodeSseFrame(ev));
        } catch {
          closed = true;
        }
      };

      const closeStream = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // Stream already closed by client abort.
        }
      };

      send({
        event: "run_started",
        data: {
          run_id: runId,
          thread_id: threadId,
          mode,
          ...(modelName ? { model: modelName } : {}),
        },
      });

      try {
        const result =
          "message" in payload
            ? await invokeAgent({
                runId,
                userId,
                quotaManager,
                threadId,
                workspaceId,
                message: payload.message,
                onEvent: send,
              })
            : await resumeAgent({
                runId,
                userId,
                quotaManager,
                threadId,
                workspaceId,
                resume: normalizedResume,
                onEvent: send,
              });

        runTotal = result.usage;
        finalStatus = result.interrupted ? "interrupted" : "completed";

        if (result.reply) {
          send({
            event: "message_delta",
            data: { teks: result.reply },
          });
        }

        if (result.interrupted) {
          for (const rawItem of result.interrupts) {
            const item =
              typeof rawItem === "object" && rawItem !== null
                ? (rawItem as Record<string, unknown>)
                : { value: rawItem };
            const isApproval = item.type === "approval";
            send({
              event: isApproval ? "approval_required" : "input_required",
              data: item,
            });
          }
        }

        send({
          event: "run_completed",
          data: {
            run_id: runId,
            status: result.interrupted ? "interrupted" : "completed",
            mode: result.mode,
            thread_id: result.threadId,
            traces: result.traces,
            usage: result.usage,
          },
        });
      } catch (err) {
        const isQuota = err instanceof QuotaError;
        const isDb =
          (err instanceof AppApiError && err.code === "DB_UNAVAILABLE") ||
          isDbConnectionError(err);

        const errorCode = isQuota
          ? "QUOTA_EXCEEDED"
          : isDb
            ? "DB_UNAVAILABLE"
            : "AGENT_RUN_ERROR";

        const pesan = isQuota
          ? "Kuota token habis. Sisa kuota akan direset sesuai batas harian/bulanan."
          : isDb
            ? "Layanan database sedang tidak tersedia. Proses dihentikan."
            : err instanceof Error
              ? err.message
              : "Terjadi kesalahan pada agen.";

        finalStatus = isQuota ? "quota_exceeded" : "failed";
        finalErrorCode = errorCode;
        finalErrorMessage = pesan;

        send({
          event: "error",
          data: { kode: errorCode, pesan },
        });

        send({
          event: "run_completed",
          data: {
            run_id: runId,
            status: "failed",
            mode,
            thread_id: threadId,
            traces: [],
            usage: runTotal,
            error_code: errorCode,
          },
        });
      } finally {
        await finishAgentRun(db, runId, {
          status: finalStatus,
          tokensIn: runTotal.input_tokens,
          tokensOut: runTotal.output_tokens,
          errorCode: finalErrorCode,
          errorMessage: finalErrorMessage,
        }).catch(() => {});
        await touchThread(db, threadId).catch(() => {});
        closeStream();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
