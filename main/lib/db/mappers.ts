import Decimal from "decimal.js";
import { AppApiError } from "@/lib/api-error";

export function toDecimal(value: string | number | Decimal): Decimal {
  if (value instanceof Decimal) {
    return value;
  }
  const dec = new Decimal(value);
  if (!dec.isFinite()) {
    throw new AppApiError(
      "VALIDATION_ERROR",
      "Nilai angka tidak valid.",
      400,
    );
  }
  return dec;
}

export function toRupiahNumber(value: string | number | Decimal): number {
  const dec = toDecimal(value);
  const num = dec.toNumber();
  if (!Number.isFinite(num) || Math.abs(num) > Number.MAX_SAFE_INTEGER) {
    throw new AppApiError(
      "VALIDATION_ERROR",
      "Nilai nominal di luar batas aman angka.",
      400,
    );
  }
  return num;
}

export function toNumericString(value: number | Decimal): string {
  return toDecimal(value).toFixed(2);
}

export function toIso(ts: Date | string): string {
  return ts instanceof Date ? ts.toISOString() : new Date(ts).toISOString();
}

export function toDateOnly(value: Date | string): string {
  if (typeof value === "string") {
    return value.slice(0, 10);
  }
  return value.toISOString().slice(0, 10);
}

type PgErrorLike = {
  code?: unknown;
  constraint?: unknown;
  constraint_name?: unknown;
  message?: unknown;
  cause?: unknown;
};

export function extractPgError(
  err: unknown,
): { code: string | null; constraint: string | null } {
  let current: unknown = err;
  for (let depth = 0; depth < 5 && current && typeof current === "object"; depth += 1) {
    const obj = current as PgErrorLike;
    if (typeof obj.code === "string" && /^[0-9A-Z]{5}$/.test(obj.code)) {
      const constraint =
        typeof obj.constraint === "string"
          ? obj.constraint
          : typeof obj.constraint_name === "string"
            ? obj.constraint_name
            : null;
      return { code: obj.code, constraint };
    }
    current = obj.cause;
  }
  return { code: null, constraint: null };
}

export function isPgUniqueViolation(
  err: unknown,
  constraintName?: string,
): boolean {
  const info = extractPgError(err);
  if (info.code !== "23505") {
    return false;
  }
  if (!constraintName) {
    return true;
  }
  if (info.constraint === constraintName) {
    return true;
  }
  if (err instanceof Error && err.message.includes(constraintName)) {
    return true;
  }
  return false;
}
