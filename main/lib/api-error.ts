import { publicText, safeFailure } from "@/lib/tool-presentation";
export type ApiErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "ACCOUNT_INACTIVE"
  | "WORKSPACE_NOT_FOUND"
  | "THREAD_NOT_FOUND"
  | "FILE_NOT_FOUND"
  | "ACTION_NOT_FOUND"
  | "AUDIT_NOT_FOUND"
  | "CANVAS_NOT_FOUND"
  | "COMPONENT_NOT_FOUND"
  | "LINK_NOT_FOUND"
  | "DATASET_NOT_FOUND"
  | "RECIPE_NOT_FOUND"
  | "COLUMN_NOT_FOUND"
  | "DECISION_NOT_FOUND"
  | "APPROVAL_REQUIRED"
  | "STEP_LIMIT"
  | "BUDGET_EXHAUSTED"
  | "COMPONENT_INCOMPATIBLE"
  | "INVALID_PORT"
  | "LINK_SHAPE_MISMATCH"
  | "LINK_TARGET_OCCUPIED"
  | "LINK_CYCLE"
  | "COMPONENT_READONLY"
  | "FORM_NOT_FOUND"
  | "RECORD_TARGET_INVALID"
  | "COLUMN_SCHEMA_MISMATCH"
  | "RECORD_LIMIT_EXCEEDED"
  | "UNSUPPORTED_FILE_TYPE"
  | "LAYOUT_INVALID"
  | "FIELD_REQUIRED"
  | "FIELD_TYPE_MISMATCH"
  | "FIELD_OUT_OF_RANGE"
  | "FIELD_INVALID_OPTION"
  | "FIELD_READONLY_LINKED"
  | "VALIDATION_ERROR"
  | "INVALID_JSON"
  | "INVALID_ACTION"
  | "FILE_EMPTY"
  | "FILE_TOO_LARGE"
  | "FILE_TOO_MANY_ROWS"
  | "INVALID_FILE"
  | "FILE_DUPLICATE"
  | "FILE_INVALID_MAPPING"
  | "MAPPING_AMBIGUOUS"
  | "THREAD_NOT_INTERRUPTED"
  | "RUN_IN_PROGRESS"
  | "IDEMPOTENCY_CONFLICT"
  | "ACTION_ALREADY_DECIDED"
  | "AUDIT_NOT_UNDOABLE"
  | "AUDIT_ALREADY_UNDONE"
  | "WORKSPACE_NOT_EMPTY"
  | "DAILY_RUN_LIMIT"
  | "DAILY_TOKEN_LIMIT"
  | "MONTHLY_TOKEN_LIMIT"
  | "QUOTA_EXCEEDED"
  | "LLM_TIMEOUT"
  | "AUTH_TIMEOUT"
  | "SETUP_TIMEOUT"
  | "RUN_TIMEOUT"
  | "DB_UNAVAILABLE"
  | "STORAGE_UNAVAILABLE"
  | "INTERNAL_ERROR";

export class AppApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(
    code: ApiErrorCode,
    message: string,
    status: number,
    details?: unknown,
  ) {
    super(message);
    this.name = "AppApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function jsonError(
  code: ApiErrorCode,
  message: string,
  status: number,
  details?: unknown,
): Response {
  const body: { error: string; code: ApiErrorCode; details?: unknown } = {
    error: message,
    code,
  };
  if (details !== undefined) {
    body.details = details;
  }
  return Response.json(body, { status });
}

export function apiErrorToResponse(err: unknown): Response {
  if (err instanceof AppApiError) {
    return jsonError(
      err.code,
      err.status >= 500 ? safeFailure : publicText(err.message),
      err.status,
      err.status < 500 ? err.details : undefined,
    );
  }
  if (missingSchema(err)) return jsonError("DB_UNAVAILABLE", schemaNotice, 503);
  if (isDbConnectionError(err)) {
    return jsonError(
      "DB_UNAVAILABLE",
      "Layanan database sedang tidak tersedia. Coba beberapa saat lagi.",
      503,
    );
  }
  return jsonError(
    "INTERNAL_ERROR",
    "Terjadi kesalahan internal. Silakan coba lagi.",
    500,
  );
}

const DB_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EHOSTUNREACH",
  "57P01",
  "57P02",
  "57P03",
  "57014",
  "08000",
  "08003",
  "08006",
  "08001",
  "08004",
  "CONNECT_TIMEOUT",
  "CONNECTION_DESTROYED",
  "CANCEL_UNANSWERED",
  "QUERY_TIMEOUT",
  "QUEUE_TIMEOUT",
  "CONNECTION_CLOSED",
  "CONNECTION_ENDED",
]);

export function isDbConnectionError(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false;
  }
  const msg = err.message;
  if (
    msg.includes("DATABASE_URL") ||
    msg.includes("ECONNREFUSED") ||
    msg.includes("CONNECT_TIMEOUT") ||
    msg.includes("statement timeout") ||
    msg.includes("connection terminated") ||
    msg.includes("Connection refused")
  ) {
    return true;
  }
  const withCode = err as Error & { code?: unknown; cause?: unknown };
  if (typeof withCode.code === "string" && DB_ERROR_CODES.has(withCode.code)) {
    return true;
  }
  if (withCode.cause && withCode.cause !== err) {
    return isDbConnectionError(withCode.cause);
  }
  return false;
}

export const schemaNotice =
  "Fitur belum tersedia. Minta administrator memeriksa migrasi database.";
export function missingSchema(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (
    ["42P01", "42703"].includes(String((err as { code?: string }).code)) ||
    (err.cause !== err && missingSchema(err.cause))
  );
}
