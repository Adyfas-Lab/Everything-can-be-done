import type {
  ComponentManifest,
  PortShape,
  WidgetComponentType,
} from "./schemas";

// Component catalog defines rendering capabilities only; data binds dynamically via datasetId + mapping.
export const COMPONENT_CATALOG: Record<WidgetComponentType, ComponentManifest> = {
  metric_card: {
    type: "metric_card",
    label: "Metric Card",
    description: "Displays a single KPI value with optional sub-metrics.",
    expectedShape: "scalar",
    goodFor: ["totals", "averages", "counts", "ratios"],
    avoidWhen: ["many rows", "time trends", "two-side comparison"],
    acceptedSources: [],
    sourceRequired: false,
    requiresApproval: false,
    priority: "P0",
    defaultSize: "sepertiga",
    defaultLayout: {
      desktop: { columnSpan: 4, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {
      unit: {
        type: "enum",
        required: false,
        description: "Fallback unit when column metadata has no unit.",
        allowedValues: ["rupiah", "persen", "angka"],
      },
    },
    resolvedDataShape: "{ nilai, label, satuan, status?, subMetrics?, nilaiDariLink? }",
    inputs: [
      {
        name: "value",
        shape: "number",
        description: "Overrides primary metric value from a linked numeric input.",
        effect: "override_primary_value",
      },
    ],
    outputs: [],
    renderer: "components/ai/widgets/MetricCard.tsx",
  },
  table: {
    type: "table",
    label: "Data Table",
    description: "Displays structured rows and columns from any dataset.",
    expectedShape: "array",
    goodFor: ["detailed rows", "grouped summaries", "audit lists"],
    avoidWhen: ["single scalar KPI", "continuous trend"],
    acceptedSources: [],
    sourceRequired: false,
    requiresApproval: false,
    priority: "P0",
    defaultSize: "penuh",
    defaultLayout: {
      desktop: { columnSpan: 12, rowSpan: 1 },
      tablet: { columnSpan: 8, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {
      maxRows: {
        type: "number",
        required: false,
        description: "Maximum rows displayed (1-200, default 50).",
      },
    },
    resolvedDataShape: "{ kolom: DataTableColumn[], baris: Record<string, string | number>[] }",
    inputs: [],
    outputs: [],
    renderer: "components/ai/widgets/DataTable.tsx",
  },
  bar_chart: {
    type: "bar_chart",
    label: "Bar Chart",
    description: "Compares numeric values across categories.",
    expectedShape: "series",
    goodFor: ["category breakdown", "side-by-side series comparison"],
    avoidWhen: ["continuous time series", "detailed rows"],
    acceptedSources: [],
    sourceRequired: false,
    requiresApproval: false,
    priority: "P0",
    defaultSize: "setengah",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {},
    resolvedDataShape: "{ kategori: string[], seri: { nama, nilai[] }[], satuan }",
    inputs: [],
    outputs: [],
    renderer: "components/ai/widgets/BarChartWidget.tsx",
  },
  line_chart: {
    type: "line_chart",
    label: "Line Chart",
    description: "Displays ordered numeric changes across time or sequence.",
    expectedShape: "series",
    goodFor: ["daily trends", "period progression"],
    avoidWhen: ["unordered nominal categories"],
    acceptedSources: [],
    sourceRequired: false,
    requiresApproval: false,
    priority: "P1",
    defaultSize: "setengah",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {},
    resolvedDataShape: "{ labels: string[], series: { name, values[] }[], unit }",
    inputs: [],
    outputs: [],
    renderer: "components/ai/widgets/LineChartWidget.tsx",
  },
  comparison: {
    type: "comparison",
    label: "Comparison",
    description: "Compares two numeric values directly with computed delta.",
    expectedShape: "pair",
    goodFor: ["estimate vs actual", "baseline vs scenario"],
    avoidWhen: ["many categories at once"],
    acceptedSources: [],
    sourceRequired: false,
    requiresApproval: false,
    priority: "P0",
    defaultSize: "setengah",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {
      unit: {
        type: "enum",
        required: false,
        description: "Fallback unit when column metadata has no unit.",
        allowedValues: ["rupiah", "persen", "angka"],
      },
    },
    resolvedDataShape: "{ leftLabel, leftValue, rightLabel, rightValue, unit, differenceLabel?, status? }",
    inputs: [
      {
        name: "left_value",
        shape: "number",
        description: "Overrides left value from a linked numeric input.",
        effect: "override_side",
      },
      {
        name: "right_value",
        shape: "number",
        description: "Overrides right value from a linked numeric input.",
        effect: "override_side",
      },
    ],
    outputs: [],
    renderer: "components/ai/widgets/ComparisonWidget.tsx",
  },
  finding_list: {
    type: "finding_list",
    label: "Finding List",
    description: "Displays notable items, anomalies, or prioritized findings.",
    expectedShape: "findings",
    goodFor: ["alerts", "prioritized observations", "exceptions"],
    avoidWhen: ["single KPI", "wide table"],
    acceptedSources: [],
    sourceRequired: false,
    requiresApproval: false,
    priority: "P0",
    defaultSize: "setengah",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {},
    resolvedDataShape: "{ items: FindingItem[] }",
    inputs: [],
    outputs: [],
    renderer: "components/ai/widgets/FindingListWidget.tsx",
  },
  insight: {
    type: "insight",
    label: "Insight Card",
    description: "Concise data-backed summary card tied to a dataset.",
    expectedShape: "narrative",
    goodFor: ["summary takeaways", "evidence notes"],
    avoidWhen: ["unsupported opinions"],
    acceptedSources: [],
    sourceRequired: false,
    requiresApproval: false,
    priority: "P1",
    defaultSize: "setengah",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {},
    resolvedDataShape: "{ summary, tone, evidenceRef, highlights[] }",
    inputs: [],
    outputs: [],
    renderer: "components/ai/widgets/InsightCard.tsx",
  },
  action_proposal: {
    type: "action_proposal",
    label: "Action Proposal",
    description: "Displays pending proposals requiring explicit user decision.",
    expectedShape: "pending_action",
    goodFor: ["approval items", "proposed edits"],
    avoidWhen: ["neutral read-only summaries"],
    acceptedSources: [],
    sourceRequired: false,
    requiresApproval: true,
    priority: "P0",
    defaultSize: "setengah",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {},
    resolvedDataShape: "{ items: PendingAction[] }",
    inputs: [],
    outputs: [],
    renderer: "components/ai/widgets/ActionProposalWidget.tsx",
  },
  source_detail: {
    type: "source_detail",
    label: "Source Detail",
    description: "Displays dataset provenance, version, and query lineage.",
    expectedShape: "provenance",
    goodFor: ["lineage", "dataset metadata"],
    avoidWhen: ["primary KPI"],
    acceptedSources: [],
    sourceRequired: false,
    requiresApproval: false,
    priority: "P0",
    defaultSize: "penuh",
    defaultLayout: {
      desktop: { columnSpan: 12, rowSpan: 1 },
      tablet: { columnSpan: 8, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {},
    resolvedDataShape: "{ files[], period?, datasetVersion, formulaSummary, selfCheck }",
    inputs: [],
    outputs: [],
    renderer: "components/ai/widgets/SourceDetailWidget.tsx",
  },
  input_field: {
    type: "input_field",
    label: "Input Field",
    description: "Captures a user parameter value to connect via links.",
    expectedShape: "input",
    goodFor: ["scenario parameters", "target thresholds"],
    avoidWhen: ["replacing computed outputs"],
    acceptedSources: [],
    sourceRequired: false,
    requiresApproval: false,
    priority: "P0",
    defaultSize: "sepertiga",
    defaultLayout: {
      desktop: { columnSpan: 4, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {
      input_type: {
        type: "enum",
        required: true,
        description: "User input control type.",
        allowedValues: ["number", "text", "select"],
      },
      unit: {
        type: "enum",
        required: false,
        description: "Unit for input_type=number.",
        allowedValues: ["rupiah", "persen", "angka"],
      },
      placeholder: {
        type: "string",
        required: false,
        description: "Hint text (max 120 chars).",
      },
      min: {
        type: "number",
        required: false,
        description: "Minimum for input_type=number.",
      },
      max: {
        type: "number",
        required: false,
        description: "Maximum for input_type=number.",
      },
      step: {
        type: "number",
        required: false,
        description: "Positive step for input_type=number.",
      },
      options: {
        type: "string_array",
        required: false,
        description: "Required for input_type=select (2-20 unique options).",
      },
    },
    resolvedDataShape: "{ inputType, value, unit, placeholder, min, max, step, options, readOnly, linkedFrom }",
    inputs: [
      {
        name: "value",
        shape: "from_input_type",
        description: "Read-only mirror from source input_field.",
        effect: "mirror_read_only",
      },
    ],
    outputs: [
      {
        name: "value",
        shape: "from_input_type",
        description: "User value flowing into linked targets.",
      },
    ],
    renderer: "components/ai/widgets/InputFieldWidget.tsx",
  },
};

export function isCatalogComponent(
  componentType: string,
): componentType is WidgetComponentType {
  return Object.prototype.hasOwnProperty.call(COMPONENT_CATALOG, componentType);
}

export function getComponentManifest(
  componentType: WidgetComponentType,
): ComponentManifest {
  return COMPONENT_CATALOG[componentType];
}

export function getPortShape(
  componentType: WidgetComponentType,
  props: Record<string, unknown>,
  direction: "input" | "output",
  portName: string,
): PortShape | null {
  const manifest = COMPONENT_CATALOG[componentType];
  const ports = direction === "input" ? manifest.inputs : manifest.outputs;
  const port = ports.find((p) => p.name === portName);
  if (!port) return null;
  if (port.shape === "from_input_type") {
    return props.input_type === "number" ? "number" : "text";
  }
  return port.shape;
}

export function getAgentComponentCatalog(filterType?: WidgetComponentType) {
  const entries = filterType
    ? [COMPONENT_CATALOG[filterType]]
    : Object.values(COMPONENT_CATALOG);

  return entries.map((m) => ({
    type: m.type,
    label: m.label,
    description: m.description,
    expectedShape: m.expectedShape,
    goodFor: m.goodFor,
    avoidWhen: m.avoidWhen,
    props: m.configProps,
    inputs: m.inputs.map((p) => ({ name: p.name, shape: p.shape, effect: p.effect })),
    outputs: m.outputs.map((p) => ({ name: p.name, shape: p.shape })),
    defaultSize: m.defaultSize,
    requiresApproval: m.requiresApproval,
  }));
}
