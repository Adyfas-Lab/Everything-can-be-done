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
  MemorySaver,
  START,
  StateGraph,
  isGraphInterrupt,
} from "@langchain/langgraph";
import {
  getOrCreateWorkspace,
  getWorkspaceGuardContext,
  resolveCanvas,
  type AnalysisTemplateId,
  type AuditLogEntry,
  type PendingAction,
  type ResolvedCanvasWidget,
} from "@/lib/analysis";
import { createAgentModel, hasLlmCredentials, SYSTEM_PROMPT } from "./model";
import { AgentState, type AgentStateType, type PlanTask } from "./state";
import { TOOLS_BY_NAME, periksaTool, runWithWorkspaceId } from "./tools";
import {
  emitAgentEvent,
  getCurrentRunTraces,
  recordToolFinish,
  recordToolStart,
  runWithTraceContext,
  summarizeToolArgs,
  summarizeToolResult,
  type AgentSseEvent,
  type ToolTraceEntry,
} from "./trace";

const CANVAS_MUTATING_TOOLS = new Set([
  "muat_data_demo",
  "analisis_bisnis",
  "buat_kanvas",
  "ubah_widget",
  "usulkan_tindakan",
  "terapkan_perubahan",
]);

const globalForLangGraph = globalThis as typeof globalThis & {
  __labaPastiCheckpointer?: MemorySaver;
};

// Persist in-memory checkpoints across Next.js dev HMR reloads.
const checkpointer =
  globalForLangGraph.__labaPastiCheckpointer ?? new MemorySaver();
if (process.env.NODE_ENV !== "production") {
  globalForLangGraph.__labaPastiCheckpointer = checkpointer;
}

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

function buildWorkspaceContextPrompt(workspaceId: string): string {
  const ws = getOrCreateWorkspace(workspaceId);
  const guard = getWorkspaceGuardContext(workspaceId);
  const fileInfo =
    ws.files.length > 0
      ? ws.files
          .map((f) => `${f.id} (${f.nama}, ${f.jenis}, ${f.status}, ${f.rowCount} baris)`)
          .join("; ")
      : "belum ada";

  return [
    `Konteks Workspace (${ws.workspaceId}):`,
    `- Template kanvas aktif: ${ws.activeTemplateId}`,
    `- File diunggah: ${fileInfo}`,
    `- Baris penjualan: ${ws.salesRows.length}, baris income: ${ws.incomeRows.length}`,
    `- Produk terdaftar: ${ws.products.size}, HPP kosong: ${guard.hppKosong.length > 0 ? guard.hppKosong.join(", ") : "tidak ada"}`,
    `- Tarif estimasi aktif: ${ws.feeRule.persenPotongan}% (${ws.feeRule.kanal})`,
    `- Dataset tersedia: estimasi=${ws.datasets.estimasi ? `v${ws.datasets.estimasi.versi}` : "belum"}, rekonsiliasi=${ws.datasets.rekonsiliasi ? `v${ws.datasets.rekonsiliasi.versi}` : "belum"}, strategiHarga=${ws.datasets.strategiHarga ? `v${ws.datasets.strategiHarga.versi}` : "belum"}`,
    `- Usulan menunggu persetujuan: ${ws.pendingActions.filter((a) => a.status === "diusulkan").length}`,
    `- Batasan: hanya jawab topik bisnis/keuangan usaha; tolak singkat topik di luar bisnis tanpa memanggil tool.`,
  ].join("\n");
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

  const model = createAgentModel();
  const response = await model.invoke([
    new SystemMessage(SYSTEM_PROMPT),
    new SystemMessage(buildWorkspaceContextPrompt(wsId)),
    ...state.messages,
  ]);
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
    emitAgentEvent({
      event: "tool_started",
      data: {
        trace_id: traceId,
        tool: toolCall.name,
        args_ringkas: argsRingkas,
        started_at: startedAt,
      },
    });

    const guardCtx = getWorkspaceGuardContext(wsId);
    const guardError = periksaTool(toolCall.name, toolCall.args, guardCtx);

    if (guardError) {
      const durasiMs = Math.round(performance.now() - startMs);
      recordToolFinish(traceId, "rejected", durasiMs, guardError);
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
      const output = await runWithWorkspaceId(wsId, () =>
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
        const ws = getOrCreateWorkspace(wsId);
        const resolved = resolveCanvas(ws);
        emitAgentEvent({
          event: "canvas_updated",
          data: {
            active_template_id: ws.activeTemplateId,
            widget_ids: resolved.map((w) => w.id),
            canvas: resolved,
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

export const agentGraph = new StateGraph(AgentState)
  .addNode("agent", agentNode)
  .addNode("tools", toolsNode)
  .addEdge(START, "agent")
  .addConditionalEdges("agent", shouldContinue, {
    tools: "tools",
    [END]: END,
  })
  .addEdge("tools", "agent")
  .compile({ checkpointer });

export type AgentRunResult = {
  threadId: string;
  workspaceId: string;
  mode: "llm" | "mock";
  reply: string;
  plan: PlanTask[];
  traces: ToolTraceEntry[];
  interrupted: boolean;
  interrupts: unknown[];
  activeTemplateId: AnalysisTemplateId;
  canvas: ResolvedCanvasWidget[];
  pendingActions: PendingAction[];
  auditLogs: AuditLogEntry[];
};

async function buildRunResult(
  threadId: string,
  workspaceId: string,
  state: AgentStateType,
): Promise<AgentRunResult> {
  const resolvedWsId = state.workspaceId || workspaceId || "default";
  const snapshot = await agentGraph.getState({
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

  const lastAiMessage = [...state.messages]
    .reverse()
    .find((msg) => isAIMessage(msg));

  const ws = getOrCreateWorkspace(resolvedWsId);

  return {
    threadId,
    workspaceId: resolvedWsId,
    mode: hasLlmCredentials() ? "llm" : "mock",
    reply: lastAiMessage
      ? cleanAgentReply(readMessageText(lastAiMessage.content))
      : "",
    plan: state.plan ?? [],
    traces: getCurrentRunTraces(),
    interrupted: interrupts.length > 0,
    interrupts,
    activeTemplateId: ws.activeTemplateId,
    canvas: resolveCanvas(ws),
    pendingActions: ws.pendingActions,
    auditLogs: ws.auditLogs,
  };
}

export async function invokeAgent(params: {
  threadId: string;
  workspaceId: string;
  message: string;
  onEvent?: (ev: AgentSseEvent) => void;
}): Promise<AgentRunResult> {
  return runWithTraceContext(params.onEvent, async () => {
    const finalState = await agentGraph.invoke(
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
  });
}

export async function resumeAgent(params: {
  threadId: string;
  resume: unknown;
  onEvent?: (ev: AgentSseEvent) => void;
}): Promise<AgentRunResult> {
  return runWithTraceContext(params.onEvent, async () => {
    const finalState = await agentGraph.invoke(
      new Command({ resume: params.resume }),
      {
        configurable: { thread_id: params.threadId },
        recursionLimit: 25,
      },
    );

    return buildRunResult(
      params.threadId,
      finalState.workspaceId || "default",
      finalState,
    );
  });
}
