import { z } from "zod";

export type ColumnType = "number" | "string" | "date" | "boolean";

export type ColumnRole =
  | "identifier"
  | "dimension"
  | "measure"
  | "time"
  | "status"
  | "cost"
  | "unknown";

export type ColumnStats = {
  nullCount: number;
  distinctCount: number;
  min?: string | number | null;
  max?: string | number | null;
  sample: Array<string | number | boolean | null>;
};

export type ColumnMeta = {
  name: string;
  type: ColumnType;
  role: ColumnRole;
  unit?: string;
  description?: string;
  stats: ColumnStats;
  confidence: number;
  userOverride?: boolean;
};

export type DataValue = string | number | boolean | null;
export type DataRow = Record<string, DataValue>;

export const JoinSpecSchema = z.object({
  with: z.string().min(1),
  how: z.enum(["left", "inner"]),
  on: z
    .array(
      z.object({
        left: z.string().min(1),
        right: z.string().min(1),
      }),
    )
    .min(1),
});

export const DeriveSpecSchema = z.object({
  name: z.string().min(1).max(80),
  expr: z.string().min(1).max(500),
  unit: z.string().max(32).optional(),
});

export const MetricSpecSchema = z.object({
  name: z.string().min(1).max(80),
  fn: z.enum(["sum", "avg", "min", "max", "count", "count_distinct"]),
  column: z.string().min(1).optional(),
});

export const SortSpecSchema = z.object({
  column: z.string().min(1),
  dir: z.enum(["asc", "desc"]),
});

export const QuerySpecSchema = z.object({
  source: z.string().min(1),
  joins: z.array(JoinSpecSchema).max(4).optional(),
  where: z.string().max(500).optional(),
  derive: z.array(DeriveSpecSchema).max(16).optional(),
  groupBy: z.array(z.string().min(1)).max(8).optional(),
  metrics: z.array(MetricSpecSchema).max(16).optional(),
  having: z.string().max(500).optional(),
  sort: z.array(SortSpecSchema).max(4).optional(),
  limit: z.number().int().min(1).max(5000).optional(),
});

export type JoinSpec = z.infer<typeof JoinSpecSchema>;
export type DeriveSpec = z.infer<typeof DeriveSpecSchema>;
export type MetricSpec = z.infer<typeof MetricSpecSchema>;
export type SortSpec = z.infer<typeof SortSpecSchema>;
export type QuerySpec = z.infer<typeof QuerySpecSchema>;

export type DatasetParentRef = {
  threadId: string;
  datasetId: string;
  version: number;
};

export type DatasetProvenance = {
  stale?: boolean;
  fileIds?: string[];
  query?: QuerySpec;
  recipeId?: string;
  parents?: DatasetParentRef[];
  sourceName?: string;
  analysisTool?: string;
  parameters?: Record<string, unknown>;
};

export type DatasetKind = "raw" | "derived" | "records";

export type GenericDatasetMeta = {
  id: string;
  workspaceId: string;
  threadId: string;
  name: string;
  kind: DatasetKind;
  version: number;
  columns: ColumnMeta[];
  rowCount: number;
  provenance: DatasetProvenance;
  contentHash?: string | null;
  createdByRole: "user" | "agent";
  createdAt: string;
};

export const STRUCTURED_ERROR_CODES = [
  "COLUMN_NOT_FOUND",
  "DATASET_NOT_FOUND",
  "FILE_NOT_FOUND",
  "RECIPE_NOT_FOUND",
  "CANVAS_NOT_FOUND",
  "COMPONENT_NOT_FOUND",
  "LINK_NOT_FOUND",
  "FORM_NOT_FOUND",
  "INVALID_TYPE",
  "INVALID_EXPRESSION",
  "INVALID_QUERY_SPEC",
  "JOIN_KEY_MISMATCH",
  "JOIN_CARDINALITY_EXCEEDED",
  "RESULT_LIMIT_EXCEEDED",
  "QUERY_TIMEOUT",
  "APPROVAL_REQUIRED",
  "STEP_LIMIT",
  "BUDGET_EXHAUSTED",
  "DUPLICATE_TOOL_CALL",
  "NOT_FOUND",
  "INVALID_MAPPING",
  "INVALID_PORT",
  "LINK_CYCLE",
  "LINK_SHAPE_MISMATCH",
  "LINK_TARGET_OCCUPIED",
  "COMPONENT_INCOMPATIBLE",
  "COMPONENT_READONLY",
  "RECORD_TARGET_INVALID",
  "COLUMN_SCHEMA_MISMATCH",
  "RECORD_LIMIT_EXCEEDED",
  "LAYOUT_INVALID",
  "FIELD_REQUIRED",
  "FIELD_TYPE_MISMATCH",
  "FIELD_OUT_OF_RANGE",
  "FIELD_INVALID_OPTION",
  "FIELD_READONLY_LINKED",
  "VALIDATION_ERROR",
  "UNSUPPORTED_FILE_TYPE",
  "INTERNAL_ERROR",
] as const;

export type StructuredErrorCode = (typeof STRUCTURED_ERROR_CODES)[number];

export type StructuredToolError = {
  ok: false;
  code: StructuredErrorCode;
  field?: string;
  message: string;
  suggestions?: string[];
  details?: unknown;
};

export type QueryInvariants = {
  inputRows: number;
  outputRows: number;
  finiteNumericColumns: string[];
  warnings: string[];
};

export type QueryExecutionResult =
  | {
      ok: true;
      columns: ColumnMeta[];
      rows: DataRow[];
      invariants: QueryInvariants;
      contentHash: string;
      durationMs: number;
    }
  | StructuredToolError;

export const MAX_RESULT_ROWS = 5000;
export const MAX_JOIN_MULTIPLIER = 10;
export const MAX_QUERY_MS = 2000;
export const MAX_EXPR_DEPTH = 16;
export const MAX_EXPR_TOKENS = 256;
