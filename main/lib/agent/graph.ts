import {
  AIMessage,
  BaseMessage,
  HumanMessage,
  SystemMessage,
  ToolMessage,
  isAIMessage,
  isHumanMessage,
} from "@langchain/core/messages";
import {
  Command,
  END,
  START,
  StateGraph,
  isGraphInterrupt,
} from "@langchain/langgraph";
import { resolveWorkspaceCanvas } from "@/lib/ai-ui/resolver";
import type {
  CanvasFrameDto,
  CanvasLinkDto,
  ResolvedCanvasComponent,
} from "@/lib/ai-ui/schemas";
import {
  runVerifikasiHasil,
  type AuditLogEntry,
  type PendingAction,
} from "@/lib/analysis";
import { getDb } from "@/lib/db/client";
import { addRunUsageTokens } from "@/lib/db/repositories/runs";
import { finishTrace, insertRunningTrace } from "@/lib/db/repositories/traces";
import { loadWorkspaceData } from "@/lib/db/repositories/workspaces";
import { getGuardContext } from "@/lib/db/services/workspace";
import { AppApiError, isDbConnectionError } from "@/lib/api-error";
import {
  buildQuotaSnapshot,
  QuotaError,
  type QuotaManager,
  type UsageTokens,
} from "@/lib/quota";
import { getCheckpointer } from "./checkpointer";
import { createAgentModel, hasLlmCredentials, SYSTEM_PROMPT } from "./model";
import { AgentState, type AgentStateType, type PlanTask } from "./state";
import { TOOLS_BY_NAME, periksaTool, runWithRunContext } from "./tools";
import {
  addRunUsage,
  emitAgentEvent,
  getCurrentRunTraces,
  getRunQuotaContext,
  getRunUsageTotal,
  recordToolFinish,
  recordToolStart,
  runWithTraceContext,
  summarizeToolArgs,
  summarizeToolResult,
  type AgentSseEvent,
  type ToolTraceEntry,
} from "./trace";

const CANVAS_MUTATING_TOOLS = new Set([
  "buat_kanvas",
  "tambah_komponen",
  "ubah_komponen",
  "hapus_komponen",
  "pindah_komponen",
  "hubungkan_kanvas",
  "putus_hubungan",
]);

function cleanAgentReply(raw: string): string {
  const lines = raw
    .replace(/\p{Extended_Pictographic}|\uFE0F/gu, "")
    .replace(/\s*→\s*/g, ": ")
    .replace(/\s*—\s*/g, " - ")
    .replace(/–/g, "-")
    .split(/\r?\n/);

  const cleanedLines: string[] = [];

  for (const line of lines) {
    // Drop Markdown table separator lines such as |---|---|
    if (/^\s*\|?[\s:-]+\|[\s|:-]*$/.test(line)) {
      continue;
    }

    let next = line;

    // Convert accidental Markdown table rows into "Label: Nilai" text.
    if (/^\s*\|.*\|\s*$/.test(next)) {
      const cells = next
        .split("|")
        .map((c) => c.trim())
        .filter(Boolean);
      if (cells.length === 0) continue;
      next = cells.length === 2 ? `${cells[0]}: ${cells[1]}` : cells.join(" | ");
    }

    next = next
      .replace(/^\s*#{1,6}\s+/, "")
      .replace(/^\s*[•*]\s+/, "- ")
      .replace(/\*\*([^*\n]+)\*\*/g, "$1")
      .replace(/\*([^*\n]+)\*/g, "$1")
      .replace(/(?<!\w)__([^_\n]+)__(?!\w)/g, "$1")
      .replace(/(?<!\w)_([^_\n]+)_(?!\w)/g, "$1")
      .replace(/`([^`\n]+)`/g, "$1")
      .replace(/\*\*/g, "")
      .replace(/[ \t]+$/g, "");

    cleanedLines.push(next);
  }

  return cleanedLines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function readMessageText(content: BaseMessage["content"]): string {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") {
          return part;
        }
        if (
          typeof part === "object" &&
          part !== null &&
          "text" in part &&
          typeof (part as { text: unknown }).text === "string"
        ) {
          return (part as { text: string }).text;
        }
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

async function buildWorkspaceContextPrompt(workspaceId: string): Promise<string> {
  const ws = await loadWorkspaceData(getDb(), workspaceId);
  const guard = await getGuardContext(workspaceId);
  const fileInfo =
    ws.files.length > 0
      ? ws.files
          .map((f) => `${f.id} (${f.nama}, ${f.jenis}, ${f.status}, ${f.rowCount} baris)`)
          .join("; ")
      : "belum ada";

  const frameSummary =
    ws.canvases.length > 0
      ? ws.canvases.map((f) => `${f.id} (${f.nama})`).join("; ")
      : "belum ada";

  return [
    `Konteks Workspace (${ws.workspaceId}):`,
    `- Kanvas aktif: ${ws.canvases.length} frame (${frameSummary}), ${ws.canvasComponents.length} komponen, ${ws.canvasLinks.length} link`,
    `- File diunggah: ${fileInfo}`,
    `- Baris penjualan: ${ws.salesRows.length}, baris income: ${ws.incomeRows.length}`,
    `- Produk terdaftar: ${ws.products.size}, HPP kosong: ${guard.hppKosong.length > 0 ? guard.hppKosong.join(", ") : "tidak ada"}`,
    `- Tarif estimasi aktif: ${ws.feeRule.persenPotongan}% (${ws.feeRule.kanal})`,
    `- Dataset tersedia: estimasi=${ws.datasets.estimasi ? `v${ws.datasets.estimasi.versi}` : "belum"}, rekonsiliasi=${ws.datasets.rekonsiliasi ? `v${ws.datasets.rekonsiliasi.versi}` : "belum"}, strategiHarga=${ws.datasets.strategiHarga ? `v${ws.datasets.strategiHarga.versi}` : "belum"}`,
    `- Usulan menunggu persetujuan: ${ws.pendingActions.filter((a) => a.status === "diusulkan").length}`,
    `- Batasan: hanya jawab topik bisnis/keuangan usaha; tolak singkat topik di luar bisnis tanpa memanggil tool.`,
  ].join("\n");
}

function estimatePromptChars(messages: BaseMessage[]): number {
  let chars = 0;
  for (const msg of messages) {
    if (typeof msg.content === "string") {
      chars += msg.content.length;
    } else if (Array.isArray(msg.content)) {
      chars += JSON.stringify(msg.content).length;
    }
    if (isAIMessage(msg) && msg.tool_calls?.length) {
      chars += JSON.stringify(msg.tool_calls).length;
    }
  }
  return chars;
}

function isRetryableLlmError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const withStatus = err as Error & { status?: number; code?: string };
  if (typeof withStatus.status === "number") {
    return withStatus.status >= 500 || withStatus.status === 429;
  }
  const msg = err.message.toLowerCase();
  return (
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("econnreset") ||
    msg.includes("fetch failed") ||
    msg.includes("network")
  );
}

async function invokeWithQuota(
  promptMessages: BaseMessage[],
  quotaCtx: { runId: string; userId: string; quotaManager: QuotaManager },
) {
  const inputChars = estimatePromptChars(promptMessages);
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let reservation: Awaited<ReturnType<QuotaManager["reserveLlmCall"]>>;
    try {
      reservation = await quotaCtx.quotaManager.reserveLlmCall({
        userId: quotaCtx.userId,
        inputChars,
      });
    } catch (err) {
      if (err instanceof QuotaError || err instanceof AppApiError) {
        throw err;
      }
      if (isDbConnectionError(err)) {
        throw new AppApiError(
          "DB_UNAVAILABLE",
          "Layanan kuota sedang tidak tersedia. Panggilan model dibatalkan.",
          503,
        );
      }
      throw new AppApiError(
        "DB_UNAVAILABLE",
        "Gagal memesan kuota token sebelum memanggil model.",
        503,
      );
    }

    let response: AIMessage;
    try {
      const model = createAgentModel({
        maxOutputTokens: reservation.reserveOutput,
      });
      response = (await model.invoke(promptMessages)) as AIMessage;
    } catch (err) {
      try {
        await quotaCtx.quotaManager.releaseReservation({
          userId: quotaCtx.userId,
          day: reservation.day,
          inputEstimate: reservation.inputEstimate,
          reserveOutput: reservation.reserveOutput,
        });
      } catch {
        // Keep fail-closed reservation if release fails during cleanup.
      }
      if (attempt < maxAttempts && isRetryableLlmError(err)) {
        continue;
      }
      throw err;
    }

    const usageMeta = response.usage_metadata;
    const replyText = readMessageText(response.content);
    const hasMeta =
      usageMeta &&
      typeof usageMeta.input_tokens === "number" &&
      typeof usageMeta.output_tokens === "number";

    const actualInput = hasMeta
      ? usageMeta.input_tokens
      : reservation.inputEstimate;
    const actualOutput = hasMeta
      ? usageMeta.output_tokens
      : Math.ceil(replyText.length / 3);

    const callTokens: UsageTokens = {
      input_tokens: actualInput,
      output_tokens: actualOutput,
      total_tokens: actualInput + actualOutput,
    };

    const runTotal = addRunUsage(actualInput, actualOutput);
    let quotaSnapshot = null;

    try {
      const reconciled = await quotaCtx.quotaManager.reconcileLlmUsage({
        userId: quotaCtx.userId,
        day: reservation.day,
        inputEstimate: reservation.inputEstimate,
        reserveOutput: reservation.reserveOutput,
        actualInput,
        actualOutput,
      });
      quotaSnapshot = buildQuotaSnapshot({
        limits: reservation.limits,
        dailyTokensUsed: reconciled.dailyTokensUsed,
        monthlyTokensUsed: reconciled.monthlyTokensUsed,
      });
    } catch {
      // Emit usage with quota: null rather than failing a completed model call.
      quotaSnapshot = null;
    }

    try {
      await addRunUsageTokens(getDb(), quotaCtx.runId, {
        tokensIn: actualInput,
        tokensOut: actualOutput,
      });
    } catch (err) {
      console.warn("[RUN_USAGE_PERSIST_FAILED]", {
        runId: quotaCtx.runId,
        reason: err instanceof Error ? err.message : "unknown",
      });
    }

    emitAgentEvent({
      event: "usage_updated",
      data: {
        run_id: quotaCtx.runId,
        call: callTokens,
        run_total: runTotal,
        quota: quotaSnapshot,
      },
    });

    return response;
  }

  throw new Error("Gagal memanggil model setelah percobaan ulang.");
}

async function agentNode(
  state: AgentStateType,
): Promise<Partial<AgentStateType>> {
  const wsId = state.workspaceId || "default";

  if (!hasLlmCredentials()) {
    const lastUserMessage = [...state.messages]
      .reverse()
      .find((msg) => isHumanMessage(msg));
    const userText = lastUserMessage
      ? readMessageText(lastUserMessage.content)
      : "";

    return {
      messages: [
        new AIMessage(
          `LangGraph aktif dalam mode mock (DEEPSEEK_API_KEY belum diset). Pesan diterima: "${userText}"`,
        ),
      ],
    };
  }

  const promptMessages: BaseMessage[] = [
    new SystemMessage(SYSTEM_PROMPT),
    new SystemMessage(await buildWorkspaceContextPrompt(wsId)),
    ...state.messages,
  ];

  const quotaCtx = getRunQuotaContext();
  if (quotaCtx?.userId && quotaCtx.quotaManager) {
    const response = await invokeWithQuota(promptMessages, {
      runId: quotaCtx.runId,
      userId: quotaCtx.userId,
      quotaManager: quotaCtx.quotaManager,
    });
    return { messages: [response] };
  }

  const model = createAgentModel({ maxOutputTokens: 1024 });
  const response = (await model.invoke(promptMessages)) as AIMessage;
  const usageMeta = response.usage_metadata;
  if (
    usageMeta &&
    typeof usageMeta.input_tokens === "number" &&
    typeof usageMeta.output_tokens === "number"
  ) {
    addRunUsage(usageMeta.input_tokens, usageMeta.output_tokens);
    if (quotaCtx?.runId) {
      await addRunUsageTokens(getDb(), quotaCtx.runId, {
        tokensIn: usageMeta.input_tokens,
        tokensOut: usageMeta.output_tokens,
      }).catch(() => {});
    }
  }
  return { messages: [response] };
}

async function toolsNode(
  state: AgentStateType,
): Promise<Partial<AgentStateType>> {
  const lastMessage = state.messages[state.messages.length - 1];
  if (
    !lastMessage ||
    !isAIMessage(lastMessage) ||
    !lastMessage.tool_calls?.length
  ) {
    return {};
  }

  const wsId = state.workspaceId || "default";
  const toolMessages: ToolMessage[] = [];
  let nextPlan: PlanTask[] | undefined;
  const runQuotaCtx = getRunQuotaContext();
  const activeRunId = runQuotaCtx?.runId ?? null;

  const persistTraceStart = async (
    traceId: string,
    toolName: string,
    argsSummary: string,
  ) => {
    if (!activeRunId) return;
    try {
      await insertRunningTrace(getDb(), {
        workspaceId: wsId,
        threadId: state.threadId,
        runId: activeRunId,
        traceId,
        toolName,
        argsSummary,
      });
    } catch (err) {
      console.warn("[TRACE_START_PERSIST_FAILED]", {
        runId: activeRunId,
        traceId,
        reason: err instanceof Error ? err.message : "unknown",
      });
    }
  };

  const persistTraceFinish = async (
    traceId: string,
    status: "ok" | "rejected" | "error",
    durationMs: number,
    summary: string,
    errorMessage?: string,
  ) => {
    if (!activeRunId) return;
    try {
      await finishTrace(getDb(), traceId, {
        status,
        durationMs,
        resultSummary: summary,
        errorMessage,
      });
    } catch (err) {
      console.warn("[TRACE_FINISH_PERSIST_FAILED]", {
        runId: activeRunId,
        traceId,
        reason: err instanceof Error ? err.message : "unknown",
      });
    }
  };

  for (const toolCall of lastMessage.tool_calls) {
    const toolCallId = toolCall.id ?? crypto.randomUUID();
    const traceId = `tr_${crypto.randomUUID().slice(0, 8)}`;
    const argsRingkas = summarizeToolArgs(toolCall.args);
    const startedAt = new Date().toISOString();
    const startMs = performance.now();

    recordToolStart({
      traceId,
      tool: toolCall.name,
      argsRingkas,
      status: "running",
      startedAt,
    });
    await persistTraceStart(traceId, toolCall.name, argsRingkas);
    emitAgentEvent({
      event: "tool_started",
      data: {
        trace_id: traceId,
        tool: toolCall.name,
        args_ringkas: argsRingkas,
        started_at: startedAt,
      },
    });

    const guardCtx = await getGuardContext(wsId);
    const guardError = periksaTool(toolCall.name, toolCall.args, guardCtx);

    if (guardError) {
      const durasiMs = Math.round(performance.now() - startMs);
      recordToolFinish(traceId, "rejected", durasiMs, guardError);
      await persistTraceFinish(traceId, "rejected", durasiMs, guardError);
      emitAgentEvent({
        event: "tool_finished",
        data: {
          trace_id: traceId,
          tool: toolCall.name,
          status: "rejected",
          durasi_ms: durasiMs,
          ringkasan: guardError,
        },
      });
      toolMessages.push(
        new ToolMessage({
          tool_call_id: toolCallId,
          name: toolCall.name,
          content: JSON.stringify({ ok: false, error: guardError }),
        }),
      );
      continue;
    }

    const registeredTool = TOOLS_BY_NAME.get(toolCall.name);
    if (!registeredTool) {
      const msg = `Tool "${toolCall.name}" tidak ditemukan di registry.`;
      const durasiMs = Math.round(performance.now() - startMs);
      recordToolFinish(traceId, "error", durasiMs, msg);
      await persistTraceFinish(traceId, "error", durasiMs, msg, msg);
      emitAgentEvent({
        event: "tool_finished",
        data: {
          trace_id: traceId,
          tool: toolCall.name,
          status: "error",
          durasi_ms: durasiMs,
          ringkasan: msg,
        },
      });
      toolMessages.push(
        new ToolMessage({
          tool_call_id: toolCallId,
          name: toolCall.name,
          content: JSON.stringify({
            ok: false,
            error: msg,
          }),
        }),
      );
      continue;
    }

    try {
      const quotaCtx = getRunQuotaContext();
      const actorId = quotaCtx?.userId ?? "";
      const output = await runWithRunContext(
        {
          userId: actorId,
          actorId,
          workspaceId: wsId,
          threadId: state.threadId,
          runId: quotaCtx?.runId ?? crypto.randomUUID(),
          mode: quotaCtx?.mode ?? "message",
        },
        () =>
          (
            registeredTool as unknown as {
              invoke: (input: unknown) => Promise<unknown>;
            }
          ).invoke(toolCall.args),
      );

      const serialized =
        typeof output === "string" ? output : JSON.stringify(output);
      const durasiMs = Math.round(performance.now() - startMs);
      const ringkasan = summarizeToolResult(toolCall.name, serialized);

      let toolFailed = false;
      try {
        const check = JSON.parse(serialized) as { ok?: boolean };
        if (check.ok === false) toolFailed = true;
      } catch {
        // Non-JSON tool output treated as success.
      }

      const finalStatus = toolFailed ? "error" : "ok";
      recordToolFinish(traceId, finalStatus, durasiMs, ringkasan);
      await persistTraceFinish(
        traceId,
        finalStatus,
        durasiMs,
        ringkasan,
        toolFailed ? ringkasan : undefined,
      );
      emitAgentEvent({
        event: "tool_finished",
        data: {
          trace_id: traceId,
          tool: toolCall.name,
          status: finalStatus,
          durasi_ms: durasiMs,
          ringkasan,
        },
      });

      if (toolCall.name === "perbarui_rencana") {
        const parsed = JSON.parse(serialized) as { tugas?: PlanTask[] };
        if (Array.isArray(parsed.tugas)) {
          nextPlan = parsed.tugas;
          emitAgentEvent({
            event: "plan_updated",
            data: { steps: parsed.tugas },
          });
        }
      }

      if (!toolFailed && CANVAS_MUTATING_TOOLS.has(toolCall.name)) {
        const ws = await loadWorkspaceData(getDb(), wsId);
        const selfCheck = ws.datasets.rekonsiliasi
          ? runVerifikasiHasil(ws, "rekonsiliasi")
          : ws.datasets.estimasi
            ? runVerifikasiHasil(ws, "estimasi")
            : null;
        const resolved = resolveWorkspaceCanvas(ws, selfCheck);
        emitAgentEvent({
          event: "canvas_updated",
          data: {
            canvases: resolved.canvases,
            components: resolved.components,
            links: resolved.links,
          },
        });
      }

      toolMessages.push(
        new ToolMessage({
          tool_call_id: toolCallId,
          name: toolCall.name,
          content: serialized,
        }),
      );
    } catch (err) {
      const durasiMs = Math.round(performance.now() - startMs);

      // LangGraph interrupt() throws a GraphInterrupt signal that must propagate to pause execution.
      if (isGraphInterrupt(err)) {
        const pauseNote = "Menunggu input atau persetujuan pengguna";
        recordToolFinish(traceId, "ok", durasiMs, pauseNote);
        await persistTraceFinish(traceId, "ok", durasiMs, pauseNote);
        emitAgentEvent({
          event: "tool_finished",
          data: {
            trace_id: traceId,
            tool: toolCall.name,
            status: "ok",
            durasi_ms: durasiMs,
            ringkasan: pauseNote,
          },
        });
        throw err;
      }

      const errorMessage =
        err instanceof Error ? err.message : "Eksekusi tool gagal.";
      recordToolFinish(traceId, "error", durasiMs, errorMessage);
      await persistTraceFinish(traceId, "error", durasiMs, errorMessage, errorMessage);
      emitAgentEvent({
        event: "tool_finished",
        data: {
          trace_id: traceId,
          tool: toolCall.name,
          status: "error",
          durasi_ms: durasiMs,
          ringkasan: errorMessage,
        },
      });
      toolMessages.push(
        new ToolMessage({
          tool_call_id: toolCallId,
          name: toolCall.name,
          content: JSON.stringify({ ok: false, error: errorMessage }),
        }),
      );
    }
  }

  return {
    messages: toolMessages,
    ...(nextPlan ? { plan: nextPlan } : {}),
  };
}

function shouldContinue(state: AgentStateType): "tools" | typeof END {
  const lastMessage = state.messages[state.messages.length - 1];
  if (lastMessage && isAIMessage(lastMessage) && lastMessage.tool_calls?.length) {
    return "tools";
  }
  return END;
}

const workflow = new StateGraph(AgentState)
  .addNode("agent", agentNode)
  .addNode("tools", toolsNode)
  .addEdge(START, "agent")
  .addConditionalEdges("agent", shouldContinue, {
    tools: "tools",
    [END]: END,
  })
  .addEdge("tools", "agent");

type CompiledAgentGraph = ReturnType<typeof createCompiledGraph>;

function createCompiledGraph() {
  return workflow.compile({ checkpointer: getCheckpointer() });
}

const globalForCompiledGraph = globalThis as typeof globalThis & {
  __athenaAgentGraph?: CompiledAgentGraph;
};

// Compile lazily so next build succeeds without opening a Postgres pool.
export function getAgentGraph(): CompiledAgentGraph {
  if (!globalForCompiledGraph.__athenaAgentGraph) {
    globalForCompiledGraph.__athenaAgentGraph = createCompiledGraph();
  }
  return globalForCompiledGraph.__athenaAgentGraph;
}

export async function getThreadPendingInterrupts(
  threadId: string,
): Promise<unknown[]> {
  try {
    const snapshot = await getAgentGraph().getState({
      configurable: { thread_id: threadId },
    });
    const interrupts: unknown[] = [];
    if (Array.isArray(snapshot.tasks)) {
      for (const task of snapshot.tasks) {
        if (Array.isArray(task.interrupts)) {
          for (const item of task.interrupts) {
            interrupts.push(item.value ?? item);
          }
        }
      }
    }
    return interrupts;
  } catch (err) {
    if (err instanceof AppApiError) {
      throw err;
    }
    if (isDbConnectionError(err)) {
      throw new AppApiError(
        "DB_UNAVAILABLE",
        "Checkpointer database sedang tidak tersedia.",
        503,
      );
    }
    throw err;
  }
}

export type AgentRunResult = {
  threadId: string;
  workspaceId: string;
  mode: "llm" | "mock";
  reply: string;
  plan: PlanTask[];
  traces: ToolTraceEntry[];
  usage: UsageTokens;
  interrupted: boolean;
  interrupts: unknown[];
  canvases: CanvasFrameDto[];
  components: ResolvedCanvasComponent[];
  links: CanvasLinkDto[];
  pendingActions: PendingAction[];
  auditLogs: AuditLogEntry[];
};

async function buildRunResult(
  threadId: string,
  workspaceId: string,
  state: AgentStateType,
): Promise<AgentRunResult> {
  const resolvedWsId = state.workspaceId || workspaceId;
  const interrupts = await getThreadPendingInterrupts(threadId);

  const lastAiMessage = [...state.messages]
    .reverse()
    .find((msg) => isAIMessage(msg));

  const ws = await loadWorkspaceData(getDb(), resolvedWsId);
  const selfCheck = ws.datasets.rekonsiliasi
    ? runVerifikasiHasil(ws, "rekonsiliasi")
    : ws.datasets.estimasi
      ? runVerifikasiHasil(ws, "estimasi")
      : null;
  const canvasSnapshot = resolveWorkspaceCanvas(ws, selfCheck);

  return {
    threadId,
    workspaceId: resolvedWsId,
    mode: hasLlmCredentials() ? "llm" : "mock",
    reply: lastAiMessage
      ? cleanAgentReply(readMessageText(lastAiMessage.content))
      : "",
    plan: state.plan ?? [],
    traces: getCurrentRunTraces(),
    usage: getRunUsageTotal(),
    interrupted: interrupts.length > 0,
    interrupts,
    canvases: canvasSnapshot.canvases,
    components: canvasSnapshot.components,
    links: canvasSnapshot.links,
    pendingActions: ws.pendingActions,
    auditLogs: ws.auditLogs,
  };
}

export async function invokeAgent(params: {
  threadId: string;
  workspaceId: string;
  message: string;
  runId?: string;
  userId?: string;
  quotaManager?: QuotaManager;
  onEvent?: (ev: AgentSseEvent) => void;
}): Promise<AgentRunResult> {
  return runWithTraceContext(
    {
      emit: params.onEvent,
      runId: params.runId,
      userId: params.userId,
      mode: "message",
      quotaManager: params.quotaManager,
    },
    async () => {
      const finalState = await getAgentGraph().invoke(
        {
          threadId: params.threadId,
          workspaceId: params.workspaceId,
          messages: [new HumanMessage(params.message)],
        },
        {
          configurable: { thread_id: params.threadId },
          recursionLimit: 25,
        },
      );

      return buildRunResult(params.threadId, params.workspaceId, finalState);
    },
  );
}

export async function resumeAgent(params: {
  threadId: string;
  workspaceId?: string;
  resume: unknown;
  runId?: string;
  userId?: string;
  quotaManager?: QuotaManager;
  onEvent?: (ev: AgentSseEvent) => void;
}): Promise<AgentRunResult> {
  return runWithTraceContext(
    {
      emit: params.onEvent,
      runId: params.runId,
      userId: params.userId,
      mode: "resume",
      quotaManager: params.quotaManager,
    },
    async () => {
      const finalState = await getAgentGraph().invoke(
        new Command({ resume: params.resume }),
        {
          configurable: { thread_id: params.threadId },
          recursionLimit: 25,
        },
      );

      return buildRunResult(
        params.threadId,
        params.workspaceId || finalState.workspaceId,
        finalState,
      );
    },
  );
}
