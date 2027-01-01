import { z } from "zod";
import type { ComponentAppearance } from "./appearance";
import {
  BarChartConfigSchema,
  LineChartConfigSchema,
  type BarChartMode,
} from "./chart-spec";
import type {
  AnalysisTemplateId,
  AuditLogEntry,
  CanvasSection,
  CanvasSize,
  PendingAction,
  SelfCheckResult,
  UploadedFileSummary,
} from "@/lib/analysis/types";

export const WIDGET_COMPONENT_TYPES = [
  "metric_card",
  "table",
  "bar_chart",
  "line_chart",
  "comparison",
  "finding_list",
  "insight",
  "action_proposal",
  "source_detail",
  "input_field",
  "kpi_scorecard",
  "pivot_table",
  "variance_bridge",
] as const;

export type WidgetComponentType = (typeof WIDGET_COMPONENT_TYPES)[number];

export const CANVAS_SIZES = ["penuh", "setengah", "sepertiga"] as const;
export type { CanvasSize };

export type PortShape =
  | "number"
  | "text"
  | "string"
  | "boolean"
  | "date"
  | "series"
  | "records"
  | "file";

export type RelationKind = "value" | "record_field" | "dataset_feed";

export const FileInputRefSchema = z
  .object({
    file_id: z.string().uuid(),
    filename: z.string().max(180).optional(),
    mime_type: z.string().max(120).optional(),
    size_bytes: z.number().int().min(0).optional(),
  })
  .strict();

export type FileInputRef = z.infer<typeof FileInputRefSchema>;
export type InputFieldValue = number | string | boolean | FileInputRef | null;

export type PortManifest = {
  name: string;
  shape: PortShape | "from_input_type";
  description: string;
  effect?: "override_primary_value" | "override_side" | "mirror_read_only";
};

export type PropSpec = {
  type: "string" | "number" | "enum" | "string_array";
  required: boolean;
  description: string;
  allowedValues?: string[];
};

export type ComponentManifest = {
  type: WidgetComponentType;
  label: string;
  description: string;
  expectedShape:
    | "scalar"
    | "array"
    | "series"
    | "pair"
    | "findings"
    | "narrative"
    | "pending_action"
    | "provenance"
    | "input";
  goodFor: string[];
  avoidWhen: string[];
  acceptedSources: string[];
  sourceRequired: boolean;
  requiresApproval: boolean;
  priority: "P0" | "P1";
  defaultSize: CanvasSize;
  defaultLayout: ResponsiveLayout;
  configProps: Record<string, PropSpec>;
  resolvedDataShape: string;
  inputs: PortManifest[];
  outputs: PortManifest[];
  renderer: string;
};

export type SourceManifest = {
  key: string;
  datasetOrigin: string;
  shape: "scalar" | "array" | "series" | "pair" | "findings" | "narrative" | "pending_action" | "provenance";
  description: string;
  acceptedComponents: WidgetComponentType[];
  isNewTarget: boolean;
};

export const TEMPLATE_KEYS = [
  "executive_summary",
  "profit_analysis",
  "reconciliation",
  "pricing_strategy",
  "sales_performance",
] as const;

export type TemplateKey = (typeof TEMPLATE_KEYS)[number];

export type MetricUnit = "rupiah" | "persen" | "angka";
export type SemanticTone = "positif" | "waspada" | "bahaya" | "netral";

export type ResponsiveBreakpointSpan = {
  columnSpan: number;
  rowSpan: number;
};

export type ResponsiveLayout = {
  desktop: ResponsiveBreakpointSpan;
  tablet: ResponsiveBreakpointSpan;
  mobile: ResponsiveBreakpointSpan;
};

export const ResponsiveBreakpointSpanSchema = z.object({
  columnSpan: z.number().int().min(1).max(12),
  rowSpan: z.number().int().min(1).max(6),
});

export const ResponsiveLayoutSchema = z.object({
  desktop: ResponsiveBreakpointSpanSchema,
  tablet: ResponsiveBreakpointSpanSchema,
  mobile: ResponsiveBreakpointSpanSchema,
});

export type MetricSubItem = {
  label: string;
  value: number;
  unit: MetricUnit;
};

export type MetricCardProps = {
  title: string;
  value: number;
  unit: MetricUnit;
  subtitle?: string;
  status?: SemanticTone;
  statusLabel?: string;
  subMetrics?: MetricSubItem[];
  loading?: boolean;
  error?: string | null;
};

export type DataTableColumn = {
  key: string;
  label: string;
  format: "text" | "rupiah" | "persen" | "angka" | "badge";
};

export type DataTableProps = {
  title: string;
  subtitle?: string;
  columns: DataTableColumn[];
  rows: Array<Record<string, string | number>>;
  maxRows?: number;
  loading?: boolean;
  error?: string | null;
};

export type ChartSeries = {
  name: string;
  values: number[];
};

export type BarChartWidgetProps = {
  title: string;
  subtitle?: string;
  categories: string[];
  series: ChartSeries[];
  unit: MetricUnit;
  mode?: BarChartMode;
  showLegend?: boolean;
  loading?: boolean;
  error?: string | null;
};

export type LineChartWidgetProps = {
  title: string;
  subtitle?: string;
  labels: string[];
  series: ChartSeries[];
  unit: MetricUnit;
  area?: boolean;
  targetSeries?: string;
  forecastStartIndex?: number;
  showLegend?: boolean;
  loading?: boolean;
  error?: string | null;
};

export type ComparisonWidgetProps = {
  title: string;
  subtitle?: string;
  leftLabel: string;
  leftValue: number;
  rightLabel: string;
  rightValue: number;
  unit: MetricUnit;
  differenceLabel?: string;
  status?: SemanticTone;
  loading?: boolean;
  error?: string | null;
};

export type FindingItem = {
  id: string;
  label: string;
  category?: string;
  severity: "tinggi" | "sedang" | "rendah" | "info";
  detail: string;
  amount?: number;
  unit?: MetricUnit;
};

export type FindingListWidgetProps = {
  title: string;
  subtitle?: string;
  items: FindingItem[];
  loading?: boolean;
  error?: string | null;
};

export type InsightCardProps = {
  title: string;
  summary: string;
  tone?: SemanticTone;
  evidenceRef?: string;
  highlights?: string[];
  loading?: boolean;
  error?: string | null;
};

export type ActionDecisionHandler = (
  actionId: string,
  decision: "setuju" | "ubah" | "tolak",
  parameterFinal?: Record<string, string | number>,
  catatan?: string,
) => void | Promise<void>;

export type ActionProposalWidgetProps = {
  title: string;
  subtitle?: string;
  items: PendingAction[];
  onDecide?: ActionDecisionHandler;
  busyActionId?: string | null;
  loading?: boolean;
  error?: string | null;
};

export type SourceFileInfo = {
  name: string;
  jenis: string;
  rowCount: number;
  status: string;
};

export type SourceDetailWidgetProps = {
  title: string;
  subtitle?: string;
  files: SourceFileInfo[];
  period?: string;
  datasetVersion?: string;
  formulaSummary?: string;
  selfCheck?: SelfCheckResult | null;
  loading?: boolean;
  error?: string | null;
};

export type InputFieldData = {
  inputType: "number" | "text" | "select" | "date" | "checkbox" | "file";
  value: InputFieldValue;
  unit: MetricUnit | null;
  placeholder: string | null;
  min: number | null;
  max: number | null;
  step: number | null;
  options: string[] | null;
  required?: boolean;
  readOnly: boolean;
  linkedFrom: { linkId: string; componentId: string; port: string } | null;
};

export type KpiScorecardItem = {
  metric: string;
  actual: number;
  target: number | null;
  variance: number | null;
  achievementPct: number | null;
  status: "on_track" | "watch" | "off_track" | "no_target";
  unit?: MetricUnit;
};

export type KpiScorecardWidgetProps = {
  title: string;
  subtitle?: string;
  items: KpiScorecardItem[];
  unit?: MetricUnit;
  loading?: boolean;
  error?: string | null;
};

export type PivotTableRow = {
  rowKey: string;
  values: Record<string, number | null>;
};

export type PivotTableWidgetProps = {
  title: string;
  subtitle?: string;
  rowLabel?: string;
  columns: string[];
  rows: PivotTableRow[];
  unit?: MetricUnit;
  showTotals?: boolean;
  loading?: boolean;
  error?: string | null;
};

export type VarianceBridgeStepProp = {
  label: string;
  kind: "baseline" | "positive" | "negative" | "total";
  delta: number;
  start: number;
  end: number;
};

export type VarianceBridgeWidgetProps = {
  title: string;
  subtitle?: string;
  steps: VarianceBridgeStepProp[];
  unit?: MetricUnit;
  loading?: boolean;
  error?: string | null;
};

export type InputFieldWidgetProps = {
  title: string;
  data?: InputFieldData;
  loading?: boolean;
  error?: string | null;
};

const UnitEnumSchema = z.enum(["rupiah", "persen", "angka"]);

const EmptyConfigSchema = z.object({}).strict();
const MetricCardConfigSchema = z.object({ unit: UnitEnumSchema.optional() }).strict();
const ComparisonConfigSchema = z.object({ unit: UnitEnumSchema.optional() }).strict();
const TableConfigSchema = z
  .object({ maxRows: z.number().int().min(1).max(200).optional() })
  .strict();

const KpiScorecardConfigSchema = z
  .object({ unit: UnitEnumSchema.optional() })
  .strict();

const PivotTableConfigSchema = z
  .object({
    unit: UnitEnumSchema.optional(),
    showTotals: z.boolean().optional(),
    rowLabel: z.string().max(60).optional(),
  })
  .strict();

const VarianceBridgeConfigSchema = z
  .object({ unit: UnitEnumSchema.optional() })
  .strict();

const InputFieldNumberConfigSchema = z
  .object({
    input_type: z.literal("number"),
    unit: UnitEnumSchema.optional(),
    placeholder: z.string().max(120).optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    step: z.number().finite().positive().optional(),
    required: z.boolean().optional(),
  })
  .strict()
  .refine(
    (val) => val.min === undefined || val.max === undefined || val.max >= val.min,
    { message: "Nilai max harus lebih besar atau sama dengan min." },
  );

const InputFieldTextConfigSchema = z
  .object({
    input_type: z.literal("text"),
    placeholder: z.string().max(120).optional(),
    max_length: z.number().int().min(1).max(2000).optional(),
    required: z.boolean().optional(),
  })
  .strict();

const InputFieldSelectConfigSchema = z
  .object({
    input_type: z.literal("select"),
    options: z
      .array(z.string().trim().min(1).max(80))
      .min(2)
      .max(20)
      .refine((arr) => new Set(arr).size === arr.length, {
        message: "Daftar options harus unik.",
      }),
    placeholder: z.string().max(120).optional(),
    required: z.boolean().optional(),
  })
  .strict();

const InputFieldDateConfigSchema = z
  .object({
    input_type: z.literal("date"),
    placeholder: z.string().max(120).optional(),
    min_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    max_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    required: z.boolean().optional(),
  })
  .strict();

const InputFieldCheckboxConfigSchema = z
  .object({
    input_type: z.literal("checkbox"),
    label: z.string().max(120).optional(),
    required: z.boolean().optional(),
  })
  .strict();

const InputFieldFileConfigSchema = z
  .object({
    input_type: z.literal("file"),
    accept: z.array(z.enum(["csv", "xlsx"])).min(1).max(2).optional(),
    max_size: z.number().int().positive().max(5 * 1024 * 1024).optional(),
    required: z.boolean().optional(),
  })
  .strict();

export const InputFieldConfigPropsSchema = z.discriminatedUnion("input_type", [
  InputFieldNumberConfigSchema,
  InputFieldTextConfigSchema,
  InputFieldSelectConfigSchema,
  InputFieldDateConfigSchema,
  InputFieldCheckboxConfigSchema,
  InputFieldFileConfigSchema,
]);

export type InputFieldConfigProps = z.infer<typeof InputFieldConfigPropsSchema>;

export const CONFIG_PROPS_SCHEMAS: Record<WidgetComponentType, z.ZodTypeAny> = {
  metric_card: MetricCardConfigSchema,
  table: TableConfigSchema,
  bar_chart: BarChartConfigSchema,
  line_chart: LineChartConfigSchema,
  comparison: ComparisonConfigSchema,
  finding_list: EmptyConfigSchema,
  insight: EmptyConfigSchema,
  action_proposal: EmptyConfigSchema,
  source_detail: EmptyConfigSchema,
  input_field: InputFieldConfigPropsSchema,
  kpi_scorecard: KpiScorecardConfigSchema,
  pivot_table: PivotTableConfigSchema,
  variance_bridge: VarianceBridgeConfigSchema,
};

export type ComponentConfigPropsIssue = {
  field?: string;
  path: string;
  message: string;
  suggestions?: string[];
};

export type ComponentConfigPropsValidation =
  | { ok: true; data: Record<string, unknown> }
  | {
      ok: false;
      error: string;
      field?: string;
      suggestions?: string[];
      issues: ComponentConfigPropsIssue[];
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function suggestionsForZodIssue(issue: z.core.$ZodIssue): string[] {
  const rec: Record<string, unknown> = isRecord(issue) ? issue : {};
  const out: string[] = [];
  if (rec.code === "unrecognized_keys" && Array.isArray(rec.keys)) {
    const keys = rec.keys.filter((k): k is string => typeof k === "string");
    if (keys.length > 0) {
      out.push(`hapus field tidak dikenal: ${keys.join(", ")}`);
    }
  }
  const allowed = Array.isArray(rec.values)
    ? rec.values
    : Array.isArray(rec.options)
      ? rec.options
      : [];
  if (
    allowed.length > 0 &&
    allowed.every(
      (v) =>
        typeof v === "string" || typeof v === "number" || typeof v === "boolean",
    )
  ) {
    out.push(`gunakan salah satu: ${allowed.join(", ")}`);
  }
  return out;
}

export function validateComponentConfigProps(
  componentType: WidgetComponentType,
  props: unknown,
): ComponentConfigPropsValidation {
  const schema = CONFIG_PROPS_SCHEMAS[componentType];
  if (!schema) {
    return {
      ok: false,
      error: `Tipe komponen "${componentType}" tidak terdaftar.`,
      field: "type",
      suggestions: [`gunakan salah satu: ${Object.keys(CONFIG_PROPS_SCHEMAS).join(", ")}`],
      issues: [],
    };
  }
  const candidate = props ?? {};
  const parsed = schema.safeParse(candidate);
  if (!parsed.success) {
    const issues: ComponentConfigPropsIssue[] = parsed.error.issues.map(
      (issue) => {
        const path = issue.path.map(String).join(".");
        const raw: Record<string, unknown> = isRecord(issue) ? issue : {};
        const unknownKey =
          issue.code === "unrecognized_keys" &&
          Array.isArray(raw.keys) &&
          typeof raw.keys[0] === "string"
            ? raw.keys[0]
            : undefined;
        const field = path || unknownKey;
        const suggestions = suggestionsForZodIssue(issue);
        return {
          ...(field ? { field } : {}),
          path,
          message: issue.message,
          ...(suggestions.length > 0 ? { suggestions } : {}),
        };
      },
    );
    const first = issues[0];
    const collectSuggestions = (items: ComponentConfigPropsIssue[]) =>
      Array.from(
        new Set(items.flatMap((item) => item.suggestions ?? [])),
      );
    const firstSuggestions = collectSuggestions(
      first?.field ? issues.filter((i) => i.field === first.field) : issues,
    );
    const msg = first
      ? `Props tidak valid untuk ${componentType}: ${first.message}`
      : `Props tidak valid untuk ${componentType}.`;
    return {
      ok: false,
      error: msg,
      ...(first?.field ? { field: first.field } : {}),
      ...(firstSuggestions.length > 0 ? { suggestions: firstSuggestions } : {}),
      issues,
    };
  }
  return { ok: true, data: parsed.data as Record<string, unknown> };
}

export type LinkedFromRef = {
  link_id: string;
  component_id: string;
  port: string;
};

export type CanvasFrameDto = {
  x?: number;
  y?: number;
  id: string;
  nama: string;
  deskripsi: string | null;
  urutan: number;
  created_at: string;
  updated_at: string;
};

export type CanvasLinkDto = {
  id: string;
  source_component_id: string;
  source_port: string;
  target_component_id: string;
  target_port: string;
  relation_kind?: RelationKind;
  config?: Record<string, unknown>;
  source_canvas_id: string;
  target_canvas_id: string;
  created_at: string;
};

export type ResolvedCanvasComponent = {
  id: string;
  canvas_id: string;
  component_type: WidgetComponentType;
  title: string;
  source_key: string | null;
  dataset_id?: string | null;
  dataset_version?: number | null;
  mapping?: Record<string, unknown>;
  provenance?: Record<string, unknown>;
  props: Record<string, unknown>;
  appearance?: ComponentAppearance;
  input_value: InputFieldValue;
  urutan: number;
  ukuran: CanvasSize;
  layout: ResponsiveLayout;
  data: unknown;
  status: "ready" | "empty" | "error";
  error: string | null;
  linked_from: LinkedFromRef | null;
  read_only: boolean;
  created_at: string;
  updated_at: string;
};

export type WorkspaceCanvasSnapshot = {
  canvases: CanvasFrameDto[];
  components: ResolvedCanvasComponent[];
  links: CanvasLinkDto[];
};

export type CanvasWidgetNode = {
  id: string;
  kind: "widget";
  component_type: WidgetComponentType | string;
  title?: string;
  source?: string;
  props: Record<string, unknown>;
  layout?: ResponsiveLayout;
  loading?: boolean;
  error?: string | null;
};

export type CanvasGroupNode = {
  id: string;
  kind: "group";
  title: string;
  description?: string;
  layout?: ResponsiveLayout;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  loading?: boolean;
  error?: string | null;
  children: CanvasWidgetNode[];
};

export type CanvasSectionNode = {
  id: string;
  kind: "section";
  sectionKey?: CanvasSection;
  title: string;
  description?: string;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  loading?: boolean;
  error?: string | null;
  children: Array<CanvasGroupNode | CanvasWidgetNode>;
};

export type CanvasNode =
  | CanvasSectionNode
  | CanvasGroupNode
  | CanvasWidgetNode;

export type CanvasTree = {
  id: string;
  title: string;
  templateKey: TemplateKey;
  sections: CanvasSectionNode[];
};

export const CanvasWidgetNodeSchema = z.object({
  id: z.string().min(1),
  kind: z.literal("widget"),
  component_type: z.string().min(1),
  title: z.string().optional(),
  source: z.string().optional(),
  props: z.record(z.string(), z.unknown()),
  layout: ResponsiveLayoutSchema.optional(),
  loading: z.boolean().optional(),
  error: z.string().nullable().optional(),
});

export const CanvasGroupNodeSchema = z.object({
  id: z.string().min(1),
  kind: z.literal("group"),
  title: z.string().min(1),
  description: z.string().optional(),
  layout: ResponsiveLayoutSchema.optional(),
  collapsible: z.boolean().optional(),
  defaultCollapsed: z.boolean().optional(),
  loading: z.boolean().optional(),
  error: z.string().nullable().optional(),
  children: z.array(CanvasWidgetNodeSchema),
});

export const CanvasSectionNodeSchema = z.object({
  id: z.string().min(1),
  kind: z.literal("section"),
  sectionKey: z.enum(["estimasi", "sudah_pasti", "perlu_ditindak"]).optional(),
  title: z.string().min(1),
  description: z.string().optional(),
  collapsible: z.boolean().optional(),
  defaultCollapsed: z.boolean().optional(),
  loading: z.boolean().optional(),
  error: z.string().nullable().optional(),
  children: z.array(z.union([CanvasGroupNodeSchema, CanvasWidgetNodeSchema])),
});

export const CanvasTreeSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  templateKey: z.enum(TEMPLATE_KEYS),
  sections: z.array(CanvasSectionNodeSchema),
});

export type TemplateMeta = {
  key: TemplateKey;
  backendId?: AnalysisTemplateId;
  label: string;
  description: string;
  priority: "P0" | "P1";
};

export type CanvasFormInputDto = {
  input_component_id: string;
  position: number;
};

export type CanvasFormDto = {
  id: string;
  canvas_id: string;
  title: string;
  description: string | null;
  submit_label: string;
  inputs: CanvasFormInputDto[];
  created_at: string;
  updated_at: string;
};

export type WorkspaceSnapshotData = {
  workspaceId: string;
  canvases: CanvasFrameDto[];
  components: ResolvedCanvasComponent[];
  links: CanvasLinkDto[];
  forms: CanvasFormDto[];
  feeRule: {
    kanal: string;
    persenPotongan: number;
    biayaTetap: number;
    updatedAt: string;
  };
  files: UploadedFileSummary[];
  pendingActions: PendingAction[];
  auditLogs: AuditLogEntry[];
  selfCheck: SelfCheckResult | null;
};
