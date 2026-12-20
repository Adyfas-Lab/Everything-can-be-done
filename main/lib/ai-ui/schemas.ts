import { z } from "zod";
import type {
  AnalysisTemplateId,
  AuditLogEntry,
  CanvasSection,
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
] as const;

export type WidgetComponentType = (typeof WIDGET_COMPONENT_TYPES)[number];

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
  loading?: boolean;
  error?: string | null;
};

export type LineChartWidgetProps = {
  title: string;
  subtitle?: string;
  labels: string[];
  series: ChartSeries[];
  unit: MetricUnit;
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

export type WorkspaceSnapshotData = {
  workspaceId: string;
  activeTemplateId: AnalysisTemplateId;
  templates: Array<{
    id: AnalysisTemplateId;
    nama: string;
    deskripsi: string;
    fokus: string;
  }>;
  feeRule: {
    kanal: string;
    persenPotongan: number;
    biayaTetap: number;
    updatedAt: string;
  };
  files: UploadedFileSummary[];
  canvas: import("@/lib/analysis/types").ResolvedCanvasWidget[];
  pendingActions: PendingAction[];
  auditLogs: AuditLogEntry[];
  selfCheck: SelfCheckResult | null;
};
