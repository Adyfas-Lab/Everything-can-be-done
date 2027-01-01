import { readJsonBodyWithLimit } from "@/app/api/_lib/body";
import { publicText, safeFailure } from "@/lib/tool-presentation";
import { missingSchema, schemaNotice } from "@/lib/api-error";
import { after } from "next/server";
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
  type DecisionEventPayload,
} from "@/lib/agent";
import {
  AppApiError,
  apiErrorToResponse,
  isDbConnectionError,
  jsonError,
  type ApiErrorCode,
} from "@/lib/api-error";
import { checkSameOrigin, requireUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { findActionById } from "@/lib/db/repositories/actions";
import {
  finishAgentRun,
  startAgentRun,
  resolveFollowup,
} from "@/lib/db/repositories/runs";
import {
  createThread,
  getOwnedThread,
  touchThread,
} from "@/lib/db/repositories/threads";
import { resolveAccountContext } from "@/lib/db/services/account";
import { log } from "@/lib/observability/log";
import {
  QuotaError,
  createDbQuotaManager,
  isTokenLimiterEnabled,
  preFlightCheckAndIncrementRun,
} from "@/lib/quota";

const ChatAttachmentSchema = z.object({
  name: z.string().trim().min(1).max(255),
  jenis: z.enum(["penjualan", "income", "generic"]),
  rowCount: z.number().int().nonnegative().optional(),
  sizeBytes: z.number().int().nonnegative().optional(),
});

const MAX_AGENT_BODY_BYTES = 64 * 1024;

const InvokeSchema = z.object({
  threadId: z.string().uuid().optional(),
  workspaceId: z.string().min(1).optional(),
  message: z.string().trim().min(1).max(8000),
  selection: z.array(z.string().uuid()).max(50).optional(),
  attachments: z.array(ChatAttachmentSchema).max(5).optional(),
});

const ResumeSchema = z.object({
  threadId: z.string().uuid(),
  workspaceId: z.string().min(1).optional(),
  resume: ResumePayloadSchema,
});

const RequestSchema = z.union([
  InvokeSchema,
  ResumeSchema,
  z.object({
    threadId: z.string().uuid(),
    workspaceId: z.string().uuid(),
    followup: z.object({
      runId: z.string().uuid(),
      action: z.enum(["continue", "retry"]),
    }),
  }),
]);

function encodeSseFrame(ev: AgentSseEvent): Uint8Array {
  const payload = `event: ${ev.event}\ndata: ${JSON.stringify(ev.data)}\n\n`;
  return new TextEncoder().encode(payload);
}

const AUTH_TIMEOUT_MS = Number(process.env.AUTH_TIMEOUT_MS) || 15_000;
const SETUP_TIMEOUT_MS = Number(process.env.SETUP_TIMEOUT_MS) || 30_000;
const RUN_TIMEOUT_MS = Number(process.env.RUN_TIMEOUT_MS) || 90_000;

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  code: ApiErrorCode,
  label: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      log.warn("timeout", { stage: code, label, timeout_ms: ms });
      reject(
        new AppApiError(
          code,
          `Proses ${label} melewati batas waktu ${Math.round(ms / 1000)} detik.`,
          504,
        ),
      );
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export async function POST(request: Request) {
  const requestStartMs = performance.now();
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

  const payload = parsed.data;
  const isLlmMode = hasLlmCredentials();
  const modelName = isLlmMode ? getAgentModelName() : null;
  const limiterEnabled = isTokenLimiterEnabled();
  const quotaManager = limiterEnabled ? createDbQuotaManager() : undefined;
  const db = getDb();
  const mode = isLlmMode ? "llm" : "mock";

  let finalizePromise: Promise<void> = Promise.resolve();
  after(async () => {
    await finalizePromise;
  });

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const startedAtMs = performance.now();
      let lastEventAtMs = startedAtMs;
      let runTotal = { input_tokens: 0, output_tokens: 0, total_tokens: 0 };
      let finalMetrics: Record<string, unknown> = {};
      let finalStatus:
        | "completed"
        | "interrupted"
        | "partial"
        | "failed"
        | "quota_exceeded" = "failed";
      let finalErrorCode: string | undefined;
      let finalErrorMessage: string | undefined;

      let userId = "";
      let workspaceId = "";
      let threadId: string | null = null;
      let runId: string | null = null;
      let runMode: "message" | "resume" =
        "message" in payload ? "message" : "resume";
      let normalizedResume: unknown;

      const decisions: AgentSseEvent[] = [];
      let completion: AgentSseEvent | undefined;
      const send = (ev: AgentSseEvent) => {
        if (ev.event === "plan_updated") finalMetrics.plan = ev.data.steps;
        if (closed) return;
        lastEventAtMs = performance.now();
        if (ev.event === "usage_updated") {
          runTotal = ev.data.run_total;
        }
        try {
          controller.enqueue(encodeSseFrame(ev));
        } catch {
          closed = true;
        }
      };

      // Heartbeat keeps event gaps <= 2s while waiting on model tokens or database queries.
      const heartbeat = setInterval(() => {
        if (closed) return;
        if (performance.now() - lastEventAtMs >= 950) {
          send({
            event: "phase",
            data: {
              state: "working",
              label: "Memproses analisis",
              elapsed_ms: Math.round(performance.now() - startedAtMs),
              heartbeat: true,
            },
          });
        }
      }, 1000);

      const closeStream = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // Stream already closed by client abort.
        }
      };

      // Flush an immediate phase frame before any auth/database roundtrip.
      send({
        event: "phase",
        data: { state: "thinking", label: "Memulai analisis", elapsed_ms: 0 },
      });
      log.debug("sse.first_event", {
        duration_ms: Math.round(performance.now() - requestStartMs),
      });

      try {
        const authStartMs = performance.now();
        const user = await withTimeout(
          requireUser(),
          AUTH_TIMEOUT_MS,
          "AUTH_TIMEOUT",
          "autentikasi",
        );
        log.debug("auth", {
          duration_ms: Math.round(performance.now() - authStartMs),
        });
        userId = user.id;

        const setupStartMs = performance.now();
        const { activeThreadId, runRow } = await withTimeout(
          (async () => {
            const context = await resolveAccountContext(
              user,
              payload.workspaceId,
            );
            workspaceId = context.workspaceId;
            let nextThreadId: string;

            if ("followup" in payload) {
              const owned = await getOwnedThread(
                db,
                workspaceId,
                payload.threadId,
              );
              if (!owned)
                throw new AppApiError(
                  "THREAD_NOT_FOUND",
                  "Percakapan tidak ditemukan.",
                  404,
                );
              nextThreadId = owned.id;
              if ((await getThreadPendingInterrupts(nextThreadId)).length)
                throw new AppApiError(
                  "APPROVAL_REQUIRED",
                  "Selesaikan keputusan tertunda.",
                  409,
                );
            } else if (runMode === "message" && "message" in payload) {
              if (payload.threadId) {
                const owned = await getOwnedThread(
                  db,
                  workspaceId,
                  payload.threadId,
                );
                if (!owned) {
                  throw new AppApiError(
                    "THREAD_NOT_FOUND",
                    "Conversation not found.",
                    404,
                  );
                }
                nextThreadId = owned.id;

                // Allow natural conversational replies to resume a pending decision interrupt.
                const pendingInterrupts =
                  await getThreadPendingInterrupts(nextThreadId);
                if (
                  pendingInterrupts.some(
                    (p) =>
                      (p as { kind?: string })?.kind === "approval" ||
                      (p as { decision_id?: string })?.decision_id?.startsWith(
                        "source:",
                      ) ||
                      (p as DecisionEventPayload)?.decision_id?.startsWith(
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
                  runMode = "resume";
                  normalizedResume = { answer: payload.message };
                }
              } else {
                const created = await createThread(db, { workspaceId });
                nextThreadId = created.id;
              }
            } else if ("resume" in payload) {
              const owned = await getOwnedThread(
                db,
                workspaceId,
                payload.threadId,
              );
              if (!owned) {
                throw new AppApiError(
                  "THREAD_NOT_FOUND",
                  "Conversation not found.",
                  404,
                );
              }
              nextThreadId = owned.id;

              if (
                payload.resume.kind === "approval" &&
                payload.resume.action_id
              ) {
                const action = await findActionById(
                  db,
                  workspaceId,
                  payload.resume.action_id,
                );
                if (!action) {
                  throw new AppApiError(
                    "ACTION_NOT_FOUND",
                    "Action proposal not found.",
                    404,
                  );
                }
              }

              const pendingInterrupts =
                await getThreadPendingInterrupts(nextThreadId);
              normalizedResume = normalizeResumePayload(
                payload.resume,
                pendingInterrupts,
              );
            } else {
              throw new AppApiError(
                "VALIDATION_ERROR",
                "Invalid payload.",
                400,
              );
            }

            return db.transaction(async (tx) => {
              if ("followup" in payload)
                await resolveFollowup(
                  tx,
                  nextThreadId,
                  userId,
                  payload.followup,
                );
              if (quotaManager || "followup" in payload) {
                await preFlightCheckAndIncrementRun({
                  userId,
                  isLlmMode,
                  manager: createDbQuotaManager(tx),
                });
              } else if (!context.limits.isActive) {
                throw new AppApiError(
                  "ACCOUNT_INACTIVE",
                  "Account is inactive.",
                  403,
                );
              }

              threadId = nextThreadId;
              const row = await startAgentRun(tx, {
                ...("followup" in payload
                  ? { followup: payload.followup }
                  : {}),
                workspaceId,
                threadId: nextThreadId,
                userId,
                mode: runMode,
                model: modelName,
              });
              return { activeThreadId: nextThreadId, runRow: row };
            });
          })(),
          SETUP_TIMEOUT_MS,
          "SETUP_TIMEOUT",
          "menyiapkan sesi",
        );
        runId = runRow.id;
        log.debug("route.setup", {
          duration_ms: Math.round(performance.now() - setupStartMs),
          run_mode: runMode,
        });

        send({
          event: "run_started",
          data: {
            run_id: runId,
            thread_id: activeThreadId,
            mode,
          },
        });

        const activeRunId = runId;
        const runAbort = new AbortController();
        const onRequestAbort = () => runAbort.abort(request.signal.reason);
        if (request.signal.aborted) {
          runAbort.abort(request.signal.reason);
        } else {
          request.signal.addEventListener("abort", onRequestAbort, {
            once: true,
          });
        }
        let runTimeoutTimer: ReturnType<typeof setTimeout> | undefined;
        const runTimeoutError = new AppApiError(
          "RUN_TIMEOUT",
          `Proses menjalankan agen melewati batas waktu ${Math.round(RUN_TIMEOUT_MS / 1000)} detik.`,
          504,
        );

        const agentRun =
          "followup" in payload ||
          (runMode === "message" && "message" in payload)
            ? invokeAgent({
                runId: activeRunId,
                userId,
                quotaManager,
                threadId: activeThreadId,
                workspaceId,
                message: "message" in payload ? payload.message : "",
                selection: "message" in payload ? payload.selection : undefined,
                followup:
                  "followup" in payload ? payload.followup.action : undefined,
                attachments:
                  "message" in payload ? payload.attachments : undefined,
                signal: runAbort.signal,
                onEvent: send,
              })
            : resumeAgent({
                runId: activeRunId,
                userId,
                quotaManager,
                threadId: activeThreadId,
                workspaceId,
                resume: normalizedResume,
                signal: runAbort.signal,
                onEvent: send,
              });
        const result = await Promise.race([
          agentRun,
          new Promise<never>((_, reject) => {
            runTimeoutTimer = setTimeout(() => {
              log.warn("timeout", {
                stage: "RUN_TIMEOUT",
                label: "menjalankan agen",
                timeout_ms: RUN_TIMEOUT_MS,
              });
              runAbort.abort(runTimeoutError);
              reject(runTimeoutError);
            }, RUN_TIMEOUT_MS);
          }),
        ]).finally(() => {
          if (runTimeoutTimer) clearTimeout(runTimeoutTimer);
          request.signal.removeEventListener("abort", onRequestAbort);
        });

        runTotal = result.usage;
        finalMetrics = { ...result.metrics, ...finalMetrics };
        finalStatus = result.status;
        const runErrorCode = result.errorCode ?? result.budgetCode;
        if (result.status === "partial" && runErrorCode) {
          finalErrorCode = runErrorCode;
          finalErrorMessage = result.budgetReason ?? undefined;
        }

        if (result.interrupted) {
          for (const rawItem of result.interrupts) {
            const item =
              typeof rawItem === "object" && rawItem !== null
                ? (rawItem as Partial<DecisionEventPayload>)
                : {};
            decisions.push({
              event: "decision_required",
              data: {
                decision_id:
                  item.decision_id ?? `dec_${crypto.randomUUID().slice(0, 8)}`,
                kind: item.kind ?? "question",
                question: publicText(
                  item.question ?? "Perlu konfirmasi pengguna.",
                ),
                reason: publicText(
                  item.reason ?? "Data atau aturan tambahan diperlukan.",
                ),
                ...(item.options ? { options: item.options } : {}),
                ...(item.impact ? { impact: item.impact } : {}),
                ...(item.target ? { target: item.target } : {}),
              },
            });
          }
        }

        completion = {
          event: "run_completed",
          data: {
            run_id: activeRunId,
            status: result.status,
            ...(result.status === "partial"
              ? { followup: "continue" as const }
              : {}),
            mode: result.mode,
            thread_id: result.threadId,
            usage: result.usage,
            metrics: result.metrics,
            ...(runErrorCode ? { error_code: runErrorCode } : {}),
          },
        };
      } catch (err) {
        console.error("agent.stream", { runId, err });
        const isQuota = err instanceof QuotaError;
        const isDb =
          (err instanceof AppApiError && err.code === "DB_UNAVAILABLE") ||
          isDbConnectionError(err);
        const appCode = err instanceof AppApiError ? err.code : null;

        const errorCode = isQuota
          ? "QUOTA_EXCEEDED"
          : isDb
            ? "DB_UNAVAILABLE"
            : (appCode ?? "AGENT_RUN_ERROR");

        const pesan = isQuota
          ? "Kuota token habis. Sisa kuota akan direset sesuai batas harian atau bulanan."
          : isDb
            ? "Layanan database sedang tidak tersedia. Proses dihentikan."
            : missingSchema(err)
              ? schemaNotice
              : err instanceof AppApiError &&
                  [
                    "APPROVAL_REQUIRED",
                    "ACTION_ALREADY_DECIDED",
                    "THREAD_NOT_INTERRUPTED",
                    "RUN_IN_PROGRESS",
                  ].includes(err.code)
                ? publicText(err.message)
                : safeFailure;

        finalStatus = isQuota ? "quota_exceeded" : "failed";
        finalErrorCode = errorCode;
        finalErrorMessage = pesan;

        log.error("error", {
          workspace_id: workspaceId,
          thread_id: threadId ?? undefined,
          run_id: runId ?? undefined,
          code: errorCode,
          message: pesan,
        });

        send({ event: "error", data: { kode: errorCode, pesan } });
        completion = {
          event: "run_completed",
          data: {
            run_id: runId ?? "",
            status: "failed",
            ...(runId && !isQuota ? { followup: "retry" as const } : {}),
            mode,
            thread_id: threadId ?? "",
            usage: runTotal,
            error_code: errorCode,
          },
        };
      } finally {
        clearInterval(heartbeat);
        const finalRunId = runId;
        const finalThreadId = threadId;
        const finalState = {
          status: finalStatus,
          tokensIn: runTotal.input_tokens,
          tokensOut: runTotal.output_tokens,
          metrics: finalMetrics,
          errorCode: finalErrorCode,
          errorMessage: finalErrorMessage,
        };
        finalizePromise = (async () => {
          if (finalRunId) {
            await finishAgentRun(db, finalRunId, finalState).catch((error) =>
              console.error("run.finalize", { runId: finalRunId, error }),
            );
          }
          if (finalThreadId) {
            await touchThread(db, finalThreadId).catch(() => {});
          }
        })();
        await finalizePromise;
        // A click can resume immediately. Release the active run before offering it.
        if (finalStatus === "interrupted") decisions.forEach(send);
        if (completion && finalStatus !== "failed" && finalStatus !== "quota_exceeded") {
          send({
            event: "phase",
            data: {
              state: "done",
              elapsed_ms: Math.round(performance.now() - startedAtMs),
            },
          });
        }
        if (completion) send(completion);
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