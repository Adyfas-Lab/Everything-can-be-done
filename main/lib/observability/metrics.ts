export type RunMetrics = {
  wall_ms: number;
  llm_calls: number;
  llm_ms: number;
  llm_ttft_ms: number | null;
  tool_ms: number;
  db_ms: number;
  hydrate_count: number;
  prompt_tokens: number;
  completion_tokens: number;
  tool_calls: number;
  max_event_gap_ms: number;
};

export class RunMetricsTracker {
  private readonly startedAtMs: number;
  private lastEventAtMs: number;
  private llmCalls = 0;
  private llmMs = 0;
  private llmTtftMs: number | null = null;
  private toolMs = 0;
  private dbMs = 0;
  private hydrateCount = 0;
  private promptTokens = 0;
  private completionTokens = 0;
  private toolCalls = 0;
  private maxEventGapMs = 0;

  constructor(startedAtMs = performance.now()) {
    this.startedAtMs = startedAtMs;
    this.lastEventAtMs = startedAtMs;
  }

  recordLlmCall(input: {
    durationMs: number;
    ttftMs?: number | null;
    promptTokens?: number;
    completionTokens?: number;
  }): void {
    this.llmCalls += 1;
    this.llmMs += Math.max(0, Math.round(input.durationMs));
    if (typeof input.ttftMs === "number" && Number.isFinite(input.ttftMs)) {
      const rounded = Math.max(0, Math.round(input.ttftMs));
      if (this.llmTtftMs === null || rounded < this.llmTtftMs) {
        this.llmTtftMs = rounded;
      }
    }
    if (typeof input.promptTokens === "number") {
      this.promptTokens += Math.max(0, Math.round(input.promptTokens));
    }
    if (typeof input.completionTokens === "number") {
      this.completionTokens += Math.max(0, Math.round(input.completionTokens));
    }
  }

  recordToolCall(durationMs: number): void {
    this.toolCalls += 1;
    this.toolMs += Math.max(0, Math.round(durationMs));
  }

  recordDbDuration(durationMs: number): void {
    this.dbMs += Math.max(0, Math.round(durationMs));
  }

  recordHydration(durationMs: number): void {
    this.hydrateCount += 1;
    this.recordDbDuration(durationMs);
  }

  recordSseEvent(nowMs = performance.now()): void {
    const gap = Math.max(0, Math.round(nowMs - this.lastEventAtMs));
    if (gap > this.maxEventGapMs) {
      this.maxEventGapMs = gap;
    }
    this.lastEventAtMs = nowMs;
  }

  snapshot(nowMs = performance.now()): RunMetrics {
    return {
      wall_ms: Math.max(0, Math.round(nowMs - this.startedAtMs)),
      llm_calls: this.llmCalls,
      llm_ms: this.llmMs,
      llm_ttft_ms: this.llmTtftMs,
      tool_ms: this.toolMs,
      db_ms: this.dbMs,
      hydrate_count: this.hydrateCount,
      prompt_tokens: this.promptTokens,
      completion_tokens: this.completionTokens,
      tool_calls: this.toolCalls,
      max_event_gap_ms: this.maxEventGapMs,
    };
  }
}

export function computePercentile(values: number[], percentile: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((percentile / 100) * sorted.length) - 1),
  );
  return sorted[idx];
}
