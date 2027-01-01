import { AsyncLocalStorage } from "node:async_hooks";
import {
  log,
  registerLogCorrelationProvider,
  type LogCorrelationContext,
} from "@/lib/observability/log";
import {
  RunMetricsTracker,
  type RunMetrics,
} from "@/lib/observability/metrics";
import type {
  QuotaManager,
  QuotaSnapshot,
  UsageTokens,
} from "@/lib/quota";
import type { RunBudget } from "./budget";
import type { RunSnapshot } from "./snapshot";
import type { PlanTask } from "./state";

export type { QuotaSnapshot, RunMetrics, UsageTokens };

export type ToolTraceEntry = {
  traceId: string;
  tool: string;
  argsRingkas: string;
  status: "running" | "ok" | "rejected" | "error";
  durasiMs?: number;
  ringkasan?: string;
  startedAt: string;
};

export type PhaseState = "thinking" | "working" | "done";

export type CanvasDeltaPayload = {
  op:
    | "canvas_created"
    | "canvas_deleted"
    | "widget_created"
    | "widget_updated"
    | "widget_deleted"
    | "widget_moved"
    | "link_created"
    | "link_deleted"
    | "record_flow_configured";
  canvas_id?: string;
  canvas?: Record<string, unknown>;
  widget?: Record<string, unknown>;
  link?: Record<string, unknown>;
  form_id?: string;
  bindings?: unknown[];
  deleted_id?: string;
  removed_link_ids?: string[];
};

export type DecisionEventPayload = {
  decision_id: string;
  kind: "question" | "input_data" | "approval";
  question: string;
  reason: string;
  options?: Array<{ label: string; value: unknown; recommended?: boolean }>;
  impact?: { summary: string; diff?: unknown };
  target?: string;
};

export type ToolTracePayload = {
  trace_id: string;
  name: string;
  status: "running" | "ok" | "rejected" | "error";
  args_ringkas?: string;
  duration_ms?: number;
  ringkasan?: string;
};

// Tool activity rides on the phase event so the UI can show live diagnostics.
export type AgentSseEvent =
  | {
      event: "run_started";
      data: {
        run_id: string;
        thread_id: string;
        mode: "llm" | "mock";
        model?: string;
      };
    }
  | {
      event: "phase";
      data: {
        state: PhaseState;
        label?: string;
        elapsed_ms?: number;
        tool?: ToolTracePayload;
        heartbeat?: boolean;
      };
    }
  | { event: "plan_updated"; data: { steps: PlanTask[] } }
  | { event: "message_delta"; data: { teks: string } }
  | { event: "decision_required"; data: DecisionEventPayload }
  | { event: "canvas_updated"; data: CanvasDeltaPayload }
  | {
      event: "usage_updated";
      data: {
        run_id: string;
        call: UsageTokens;
        run_total: UsageTokens;
        quota: QuotaSnapshot | null;
      };
    }
  | {
      event: "run_completed";
      data: {
        run_id: string;
        status: "completed" | "interrupted" | "partial" | "failed";
        mode: "llm" | "mock";
        thread_id: string;
        usage: UsageTokens;
        metrics?: RunMetrics;
        followup?: "continue" | "retry";
        error_code?: string;
      };
    }
  | { event: "error"; data: { kode: string; pesan: string } };

type RunTraceContext = {
  emit?: (ev: AgentSseEvent) => void;
  runId: string;
  workspaceId?: string;
  threadId?: string;
  step: number;
  userId?: string;
  mode: "message" | "resume";
  quotaManager?: QuotaManager;
  snapshot?: RunSnapshot;
  budget?: RunBudget;
  runTotal: UsageTokens;
  metrics: RunMetricsTracker;
  lastEventAtMs: number;
  signal?: AbortSignal;
  pendingWrites: Array<Promise<unknown>>;
};

const runContextStorage = new AsyncLocalStorage<RunTraceContext>();

registerLogCorrelationProvider((): LogCorrelationContext | null => {
  const ctx = runContextStorage.getStore();
  if (!ctx) return null;
  return {
    workspace_id: ctx.workspaceId,
    thread_id: ctx.threadId,
    run_id: ctx.runId,
    step: ctx.step,
  };
});

export function runWithTraceContext<T>(
  options: {
    emit?: (ev: AgentSseEvent) => void;
    runId?: string;
    workspaceId?: string;
    threadId?: string;
    userId?: string;
    mode?: "message" | "resume";
    quotaManager?: QuotaManager;
    snapshot?: RunSnapshot;
    budget?: RunBudget;
    signal?: AbortSignal;
  },
  fn: () => Promise<T>,
): Promise<T> {
  const tracker = new RunMetricsTracker();
  if (options.snapshot) {
    tracker.recordHydration(options.snapshot.hydrateMs);
  }
  return runContextStorage.run(
    {
      emit: options.emit,
      runId: options.runId ?? crypto.randomUUID(),
      workspaceId: options.workspaceId,
      threadId: options.threadId,
      step: 0,
      userId: options.userId,
      mode: options.mode ?? "message",
      quotaManager: options.quotaManager,
      snapshot: options.snapshot,
      budget: options.budget,
      runTotal: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
      metrics: tracker,
      lastEventAtMs: performance.now(),
      signal: options.signal,
      pendingWrites: [],
    },
    fn,
  );
}

export function trackBackgroundWrite(promise: Promise<unknown>): void {
  const ctx = runContextStorage.getStore();
  if (!ctx) return;
  ctx.pendingWrites.push(promise.catch(() => {}));
}

export async function flushBackgroundWrites(timeoutMs = 4000): Promise<void> {
  const ctx = runContextStorage.getStore();
  if (!ctx || ctx.pendingWrites.length === 0) return;
  const batch = ctx.pendingWrites.splice(0, ctx.pendingWrites.length);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), timeoutMs);
  });
  const result = await Promise.race([
    Promise.allSettled(batch).then(() => "done" as const),
    timeout,
  ]);
  if (timer) clearTimeout(timer);
  if (result === "timeout") {
    log.warn("writes.flush_timeout", {
      pending: batch.length,
      timeout_ms: timeoutMs,
    });
  }
}

export function getLastEventAtMs(): number {
  return runContextStorage.getStore()?.lastEventAtMs ?? 0;
}

export function getRunContext(): RunTraceContext | null {
  return runContextStorage.getStore() ?? null;
}

export function getRunSnapshot(): RunSnapshot | null {
  return runContextStorage.getStore()?.snapshot ?? null;
}

export function getRunBudget(): RunBudget | null {
  return runContextStorage.getStore()?.budget ?? null;
}

export function getRunSignal(): AbortSignal | undefined {
  return runContextStorage.getStore()?.signal;
}

export function incrementRunStep(): number {
  const ctx = runContextStorage.getStore();
  if (!ctx) return 0;
  ctx.step += 1;
  return ctx.step;
}

export function getRunMetricsTracker(): RunMetricsTracker | null {
  return runContextStorage.getStore()?.metrics ?? null;
}

export function getRunMetrics(): RunMetrics {
  const tracker = runContextStorage.getStore()?.metrics;
  return tracker ? tracker.snapshot() : new RunMetricsTracker().snapshot();
}

export function getRunQuotaContext(): {
  runId: string;
  userId?: string;
  mode: "message" | "resume";
  quotaManager?: QuotaManager;
} | null {
  const ctx = runContextStorage.getStore();
  if (!ctx) return null;
  return {
    runId: ctx.runId,
    userId: ctx.userId,
    mode: ctx.mode,
    quotaManager: ctx.quotaManager,
  };
}

export function addRunUsage(inputTokens: number, outputTokens: number): UsageTokens {
  const ctx = runContextStorage.getStore();
  const callInput = Math.max(0, Math.round(inputTokens));
  const callOutput = Math.max(0, Math.round(outputTokens));
  if (!ctx) {
    return {
      input_tokens: callInput,
      output_tokens: callOutput,
      total_tokens: callInput + callOutput,
    };
  }
  ctx.runTotal.input_tokens += callInput;
  ctx.runTotal.output_tokens += callOutput;
  ctx.runTotal.total_tokens =
    ctx.runTotal.input_tokens + ctx.runTotal.output_tokens;
  return { ...ctx.runTotal };
}

export function getRunUsageTotal(): UsageTokens {
  const ctx = runContextStorage.getStore();
  if (!ctx) {
    return { input_tokens: 0, output_tokens: 0, total_tokens: 0 };
  }
  return { ...ctx.runTotal };
}

export function emitAgentEvent(ev: AgentSseEvent): void {
  const ctx = runContextStorage.getStore();
  if (ctx) {
    ctx.lastEventAtMs = performance.now();
    ctx.metrics.recordSseEvent(ctx.lastEventAtMs);
    ctx.emit?.(ev);
  }
}
