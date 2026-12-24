import { createHash } from "node:crypto";

export type LogLevel = "debug" | "info" | "warn" | "error";

export type LogEventName =
  | "run.start"
  | "run.end"
  | "llm.call.start"
  | "llm.call.end"
  | "tool.call.start"
  | "tool.call.end"
  | "validation.failed"
  | "query.start"
  | "query.end"
  | "dataset.created"
  | "dataset.updated"
  | "widget.created"
  | "widget.updated"
  | "widget.deleted"
  | "decision.requested"
  | "decision.answered"
  | "workspace.hydrated"
  | "ingest.start"
  | "ingest.end"
  | "budget.exhausted"
  | "error";

export type LogCorrelationContext = {
  workspace_id?: string;
  thread_id?: string;
  run_id?: string;
  step?: number;
};

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const REDACTED_KEYS = new Set([
  "password",
  "token",
  "secret",
  "apikey",
  "api_key",
  "authorization",
  "cookie",
  "email",
  "phone",
  "hp",
  "alamat",
  "address",
  "nik",
  "rows",
  "rawrows",
  "raw_rows",
  "data",
  "content",
]);

const MAX_SUMMARY_LENGTH = 500;

let correlationProvider: (() => LogCorrelationContext | null) | null = null;

export function registerLogCorrelationProvider(
  provider: () => LogCorrelationContext | null,
): void {
  correlationProvider = provider;
}

export function getLogLevel(): LogLevel {
  const raw = process.env.ATHENA_LOG_LEVEL?.trim().toLowerCase();
  if (raw === "debug" || raw === "info" || raw === "warn" || raw === "error") {
    return raw;
  }
  return process.env.NODE_ENV === "production" ? "info" : "debug";
}

export function shouldLog(level: LogLevel): boolean {
  return LEVEL_PRIORITY[level] >= LEVEL_PRIORITY[getLogLevel()];
}

export function computeArgsHash(args: unknown): string {
  try {
    const serialized = typeof args === "string" ? args : JSON.stringify(args ?? {});
    return createHash("sha256").update(serialized).digest("hex").slice(0, 12);
  } catch {
    return "unhashable00";
  }
}

export function truncateSummary(value: unknown, maxLen = MAX_SUMMARY_LENGTH): string {
  const text =
    typeof value === "string"
      ? value
      : (() => {
          try {
            return JSON.stringify(value);
          } catch {
            return String(value);
          }
        })();
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(0, maxLen - 3))}...`;
}

function sanitizeLogValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "string") {
    return value.length > MAX_SUMMARY_LENGTH
      ? `${value.slice(0, MAX_SUMMARY_LENGTH - 3)}...`
      : value;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: truncateSummary(value.message),
      ...(value.stack ? { stack: truncateSummary(value.stack, MAX_SUMMARY_LENGTH) } : {}),
    };
  }
  if (depth >= 3) {
    return "[truncated]";
  }
  if (Array.isArray(value)) {
    const sliced = value.slice(0, 10).map((item) => sanitizeLogValue(item, depth + 1));
    if (value.length > 10) {
      sliced.push(`[+${value.length - 10} more]`);
    }
    return sliced;
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      const normalized = key.toLowerCase();
      if (REDACTED_KEYS.has(normalized)) {
        out[key] = "[redacted]";
      } else {
        out[key] = sanitizeLogValue(entry, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export function sanitizeFields(
  fields?: Record<string, unknown>,
): Record<string, unknown> {
  if (!fields) return {};
  const sanitized = sanitizeLogValue(fields, 0);
  return typeof sanitized === "object" && sanitized !== null && !Array.isArray(sanitized)
    ? (sanitized as Record<string, unknown>)
    : {};
}

export function summarizeArgKeys(args: unknown): string {
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    return "-";
  }
  const keys = Object.keys(args as Record<string, unknown>);
  if (keys.length === 0) return "-";
  return truncateSummary(keys.join(", "), 200);
}

function writeLogLine(
  level: LogLevel,
  event: LogEventName | string,
  fields?: Record<string, unknown>,
): void {
  if (!shouldLog(level)) return;
  const ctx = correlationProvider?.() ?? {};
  const record: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(ctx.workspace_id ? { workspace_id: ctx.workspace_id } : {}),
    ...(ctx.thread_id ? { thread_id: ctx.thread_id } : {}),
    ...(ctx.run_id ? { run_id: ctx.run_id } : {}),
    ...(typeof ctx.step === "number" ? { step: ctx.step } : {}),
    ...sanitizeFields(fields),
  };

  try {
    if (process.env.NODE_ENV !== "production") {
      const ctxPairs = [
        ctx.run_id ? `run=${String(ctx.run_id).slice(0, 8)}` : "",
        ctx.thread_id ? `thread=${String(ctx.thread_id).slice(0, 8)}` : "",
        ctx.workspace_id ? `ws=${String(ctx.workspace_id).slice(0, 8)}` : "",
        typeof ctx.step === "number" ? `step=${ctx.step}` : "",
      ].filter(Boolean);
      const fieldPairs = Object.entries(record)
        .filter(
          ([key]) =>
            ![
              "ts",
              "level",
              "event",
              "workspace_id",
              "thread_id",
              "run_id",
              "step",
            ].includes(key),
        )
        .map(([key, value]) => {
          const text =
            typeof value === "string" ? value : JSON.stringify(value);
          return `${key}=${text}`;
        });
      const time = new Date().toISOString().slice(11, 23);
      const line = `${time} ${level.toUpperCase().padEnd(5)} ${event}${
        ctxPairs.length ? ` [${ctxPairs.join(" ")}]` : ""
      }${fieldPairs.length ? ` ${fieldPairs.join(" ")}` : ""}\n`;
      process.stdout.write(line);
    } else {
      process.stdout.write(`${JSON.stringify(record)}\n`);
    }
  } catch {
    // Never break application control flow on stdout write errors.
  }
}

export const log = {
  debug(event: LogEventName | string, fields?: Record<string, unknown>): void {
    writeLogLine("debug", event, fields);
  },
  info(event: LogEventName | string, fields?: Record<string, unknown>): void {
    writeLogLine("info", event, fields);
  },
  warn(event: LogEventName | string, fields?: Record<string, unknown>): void {
    writeLogLine("warn", event, fields);
  },
  error(event: LogEventName | string, fields?: Record<string, unknown>): void {
    writeLogLine("error", event, fields);
  },
};
