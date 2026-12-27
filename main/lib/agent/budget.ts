import { computeArgsHash } from "@/lib/observability/log";

export type BudgetStopCode =
  | "STEP_LIMIT"
  | "BUDGET_EXHAUSTED"
  | "DUPLICATE_TOOL_CALL";

export type BudgetCheckResult =
  | { allowed: true }
  | {
      allowed: false;
      code: BudgetStopCode;
      reason: string;
    };

export type BudgetConfig = {
  maxLlmCalls: number;
  maxToolCalls: number;
  maxWallMs: number;
  maxDuplicateToolCalls: number;
  maxSameErrorRetries: number;
};

export const MIN_DEFAULT_LLM_CALLS = 6;
export const MAX_DEFAULT_LLM_CALLS = 8;
export const DEFAULT_MAX_LLM_CALLS = 8;

// Env override is clamped to a safe 6-8 band; explicit constructor config always wins.
export function getEnvMaxLlmCalls(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = env.AGENT_MAX_LLM_CALLS?.trim();
  if (!raw) return DEFAULT_MAX_LLM_CALLS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return DEFAULT_MAX_LLM_CALLS;
  return Math.min(MAX_DEFAULT_LLM_CALLS, Math.max(MIN_DEFAULT_LLM_CALLS, parsed));
}

export const DEFAULT_RUN_BUDGET: BudgetConfig = {
  maxLlmCalls: DEFAULT_MAX_LLM_CALLS,
  maxToolCalls: 12,
  maxWallMs: 30_000,
  maxDuplicateToolCalls: 1,
  maxSameErrorRetries: 1,
};

export class RunBudget {
  readonly config: BudgetConfig;
  private readonly startedAtMs: number;
  private llmCalls = 0;
  private toolCalls = 0;
  private readonly callCounts = new Map<string, number>();
  private readonly errorCounts = new Map<string, number>();

  constructor(config?: Partial<BudgetConfig>, startedAtMs = performance.now()) {
    const { maxLlmCalls: explicitMaxLlmCalls, ...rest } = config ?? {};
    this.config = {
      ...DEFAULT_RUN_BUDGET,
      ...rest,
      maxLlmCalls: explicitMaxLlmCalls ?? getEnvMaxLlmCalls(),
    };
    this.startedAtMs = startedAtMs;
  }

  get counts() {
    return {
      llmCalls: this.llmCalls,
      toolCalls: this.toolCalls,
      elapsedMs: Math.round(performance.now() - this.startedAtMs),
    };
  }

  checkBeforeLlm(): BudgetCheckResult {
    const elapsed = performance.now() - this.startedAtMs;
    if (elapsed >= this.config.maxWallMs) {
      return {
        allowed: false,
        code: "BUDGET_EXHAUSTED",
        reason: `Wall time budget (${this.config.maxWallMs} ms) exhausted.`,
      };
    }
    if (this.llmCalls >= this.config.maxLlmCalls) {
      return {
        allowed: false,
        code: "STEP_LIMIT",
        reason: `Model call budget (${this.config.maxLlmCalls}) reached.`,
      };
    }
    return { allowed: true };
  }

  consumeLlmCall(): void {
    this.llmCalls += 1;
  }

  checkBeforeTool(toolName: string, args: unknown): BudgetCheckResult {
    const elapsed = performance.now() - this.startedAtMs;
    if (elapsed >= this.config.maxWallMs) {
      return {
        allowed: false,
        code: "BUDGET_EXHAUSTED",
        reason: `Wall time budget (${this.config.maxWallMs} ms) exhausted.`,
      };
    }
    if (this.toolCalls >= this.config.maxToolCalls) {
      return {
        allowed: false,
        code: "STEP_LIMIT",
        reason: `Tool call budget (${this.config.maxToolCalls}) reached.`,
      };
    }

    const signature = `${toolName}:${computeArgsHash(args)}`;
    const prevCount = this.callCounts.get(signature) ?? 0;
    if (prevCount >= this.config.maxDuplicateToolCalls + 1) {
      return {
        allowed: false,
        code: "DUPLICATE_TOOL_CALL",
        reason: `Repeated identical call to "${toolName}" stopped to avoid loops.`,
      };
    }

    return { allowed: true };
  }

  consumeToolCall(toolName: string, args: unknown): void {
    this.toolCalls += 1;
    const signature = `${toolName}:${computeArgsHash(args)}`;
    this.callCounts.set(signature, (this.callCounts.get(signature) ?? 0) + 1);
  }

  recordToolError(toolName: string, errorCode: string): { shouldStop: boolean; count: number } {
    const key = `${toolName}:${errorCode}`;
    const next = (this.errorCounts.get(key) ?? 0) + 1;
    this.errorCounts.set(key, next);
    return {
      shouldStop: next > this.config.maxSameErrorRetries,
      count: next,
    };
  }
}
