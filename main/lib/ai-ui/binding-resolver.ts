import Decimal from "decimal.js";
import type { ColumnMeta, DataRow, DataValue } from "@/lib/data/types";
import type {
  ComparisonWidgetProps,
  DataTableColumn,
  FindingItem,
  InputFieldData,
  KpiScorecardItem,
  LineChartWidgetProps,
  MetricUnit,
  PivotTableRow,
  SemanticTone,
  VarianceBridgeStepProp,
  WidgetComponentType,
} from "./schemas";

export type BoundDataset = {
  id: string;
  name: string;
  kind: "raw" | "derived" | "records";
  version: number;
  columns: ColumnMeta[];
  rows: DataRow[];
  provenance?: Record<string, unknown>;
};

export type WidgetDataMapping = {
  label?: string;
  value?: string;
  x?: string;
  series?: string[];
  columns?: string[];
  detail?: string;
  category?: string;
  severity?: string;
  left?: string;
  right?: string;
  target?: string;
  variance?: string;
  achievement_pct?: string;
  status?: string;
  kind?: string;
  delta?: string;
  start?: string;
  end?: string;
  leftLabel?: string;
  rightLabel?: string;
  summary?: string;
  unit?: MetricUnit;
};

export type BoundWidgetInput = {
  id: string;
  componentType: WidgetComponentType;
  title: string;
  datasetId: string | null;
  datasetVersion: number | null;
  mapping: WidgetDataMapping;
  props: Record<string, unknown>;
  inputValue: number | string | boolean | Record<string, unknown> | null;
};

export type BoundResolutionResult =
  | { status: "ready"; data: unknown; error: null }
  | { status: "empty"; data: unknown; error: null }
  | { status: "error"; data: null; error: string };

function inferTableFormat(col: ColumnMeta): DataTableColumn["format"] {
  if (col.role === "status") return "badge";
  if (col.type === "number") {
    if (col.unit === "IDR" || col.unit === "rupiah") return "rupiah";
    if (col.unit === "%" || col.unit === "persen") return "persen";
    return "angka";
  }
  return "text";
}

function inferMetricUnit(col: ColumnMeta | undefined, mapping: WidgetDataMapping, props: Record<string, unknown>): MetricUnit {
  if (mapping.unit === "rupiah" || mapping.unit === "persen" || mapping.unit === "angka") {
    return mapping.unit;
  }
  if (props.unit === "rupiah" || props.unit === "persen" || props.unit === "angka") {
    return props.unit;
  }
  if (col?.unit === "IDR" || col?.unit === "rupiah") return "rupiah";
  if (col?.unit === "%" || col?.unit === "persen") return "persen";
  return "angka";
}

function toFiniteNumber(val: DataValue | undefined): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  return null;
}

function formatDifference(diff: number, unit: MetricUnit): string {
  const abs = Math.round(Math.abs(diff)).toLocaleString("id-ID");
  if (diff === 0) return "No difference";
  const sign = diff > 0 ? "+" : "-";
  if (unit === "rupiah") return `${sign}Rp${abs}`;
  if (unit === "persen") return `${sign}${Number(Math.abs(diff).toFixed(1)).toLocaleString("id-ID")}%`;
  return `${sign}${abs}`;
}

function resolveInputField(
  props: Record<string, unknown>,
  inputValue: number | string | boolean | Record<string, unknown> | null,
): BoundResolutionResult {
  const inputType =
    props.input_type === "number" ||
    props.input_type === "text" ||
    props.input_type === "select" ||
    props.input_type === "date" ||
    props.input_type === "checkbox" ||
    props.input_type === "file"
      ? props.input_type
      : "text";
  const unit: MetricUnit | null =
    inputType === "number" && (props.unit === "rupiah" || props.unit === "persen" || props.unit === "angka")
      ? props.unit
      : null;

  const data: InputFieldData = {
    inputType,
    value: (inputValue ?? null) as InputFieldData["value"],
    unit,
    placeholder: typeof props.placeholder === "string" ? props.placeholder : null,
    min: typeof props.min === "number" ? props.min : null,
    max: typeof props.max === "number" ? props.max : null,
    step: typeof props.step === "number" ? props.step : null,
    options: Array.isArray(props.options) ? (props.options as string[]) : null,
    required: props.required === true,
    readOnly: false,
    linkedFrom: null,
  };
  return { status: "ready", data, error: null };
}

export function resolveBoundWidget(
  component: BoundWidgetInput,
  datasetMap: Map<string, BoundDataset>,
): BoundResolutionResult {
  const { componentType, mapping, props, title, datasetId, inputValue } = component;

  if (componentType === "input_field") {
    return resolveInputField(props, inputValue);
  }

  if (!datasetId) {
    if (componentType === "metric_card") {
      return {
        status: "empty",
        data: { nilai: null, label: title, satuan: inferMetricUnit(undefined, mapping, props) },
        error: null,
      };
    }
    if (componentType === "comparison") {
      return {
        status: "empty",
        data: {
          leftLabel: mapping.leftLabel ?? "Left",
          leftValue: null,
          rightLabel: mapping.rightLabel ?? "Right",
          rightValue: null,
          unit: inferMetricUnit(undefined, mapping, props),
        },
        error: null,
      };
    }
    if (componentType === "kpi_scorecard") {
      return { status: "empty", data: { items: [], unit: inferMetricUnit(undefined, mapping, props) }, error: null };
    }
    if (componentType === "pivot_table") {
      return { status: "empty", data: { columns: [], rows: [], unit: inferMetricUnit(undefined, mapping, props) }, error: null };
    }
    if (componentType === "variance_bridge") {
      return { status: "empty", data: { steps: [], unit: inferMetricUnit(undefined, mapping, props) }, error: null };
    }
    if (componentType === "action_proposal") {
      return { status: "empty", data: { items: [] }, error: null };
    }
    return {
      status: "empty",
      data: null,
      error: null,
    };
  }

  const dataset = datasetMap.get(datasetId);
  if (!dataset) {
    return {
      status: "error",
      data: null,
      error: `Dataset "${datasetId}" not found.`,
    };
  }

  const colMap = new Map(dataset.columns.map((c) => [c.name, c]));
  const rows = dataset.rows;

  if (componentType === "table") {
    const selectedCols =
      mapping.columns?.length
        ? mapping.columns.filter((name) => colMap.has(name))
        : dataset.columns.map((c) => c.name);
    if (selectedCols.length === 0) {
      return { status: "error", data: null, error: "No valid columns mapped for table." };
    }
    const maxRows =
      typeof props.maxRows === "number" && Number.isInteger(props.maxRows) && props.maxRows >= 1
        ? Math.min(200, props.maxRows)
        : 50;
    const kolom: DataTableColumn[] = selectedCols.map((name) => ({
      key: name,
      label: name,
      format: inferTableFormat(colMap.get(name)!),
    }));
    const baris = rows.slice(0, maxRows).map((r) => {
      const out: Record<string, string | number> = {};
      for (const col of selectedCols) {
        const v = r[col];
        if (typeof v === "number" && Number.isFinite(v)) out[col] = v;
        else if (v === null || v === undefined) out[col] = "-";
        else out[col] = String(v);
      }
      return out;
    });
    return {
      status: baris.length > 0 ? "ready" : "empty",
      data: { kolom, baris },
      error: null,
    };
  }

  if (componentType === "metric_card") {
    const valueColName =
      mapping.value ??
      dataset.columns.find((c) => c.type === "number")?.name;
    const valueCol = valueColName ? colMap.get(valueColName) : undefined;
    const unit = inferMetricUnit(valueCol, mapping, props);

    if (!valueColName || !valueCol) {
      return { status: "error", data: null, error: `Metric column "${valueColName ?? ""}" not found.` };
    }
    if (rows.length === 0) {
      return {
        status: "empty",
        data: { nilai: null, label: mapping.label ?? title, satuan: unit },
        error: null,
      };
    }
    const firstRow = rows[0];
    const numVal = toFiniteNumber(firstRow[valueColName]);
    const subCols = dataset.columns
      .filter((c) => c.name !== valueColName && c.type === "number")
      .slice(0, 4);
    const subMetrics = subCols.map((c) => ({
      label: c.name,
      value: toFiniteNumber(firstRow[c.name]) ?? 0,
      nilai: toFiniteNumber(firstRow[c.name]) ?? 0,
      unit: inferMetricUnit(c, {}, {}),
      satuan: inferMetricUnit(c, {}, {}),
    }));

    return {
      status: numVal === null ? "empty" : "ready",
      data: {
        nilai: numVal,
        label: mapping.label ?? title,
        satuan: unit,
        ...(subMetrics.length > 0 ? { subMetrics } : {}),
      },
      error: null,
    };
  }

  if (componentType === "bar_chart" || componentType === "line_chart") {
    const labelCol =
      mapping.x ??
      mapping.label ??
      dataset.columns.find((c) => c.type !== "number")?.name ??
      dataset.columns[0]?.name;
    const seriesCols =
      mapping.series?.length
        ? mapping.series.filter((name) => colMap.has(name))
        : mapping.value && colMap.has(mapping.value)
          ? [mapping.value]
          : dataset.columns.filter((c) => c.type === "number").slice(0, 3).map((c) => c.name);

    if (!labelCol || seriesCols.length === 0) {
      return { status: "error", data: null, error: "Chart mapping requires a label column and numeric series." };
    }
    if (rows.length === 0) {
      return {
        status: "empty",
        data:
          componentType === "bar_chart"
            ? { kategori: [], seri: [], satuan: "angka" }
            : { labels: [], series: [], unit: "angka" },
        error: null,
      };
    }

    const labels = rows.map((r) => String(r[labelCol] ?? "-"));
    const unit = inferMetricUnit(colMap.get(seriesCols[0]), mapping, props);

    if (componentType === "bar_chart") {
      return {
        status: "ready",
        data: {
          kategori: labels,
          seri: seriesCols.map((name) => ({
            nama: name,
            nilai: rows.map((r) => toFiniteNumber(r[name]) ?? 0),
          })),
          satuan: unit,
        } satisfies { kategori: string[]; seri: Array<{ nama: string; nilai: number[] }>; satuan: MetricUnit },
        error: null,
      };
    }

    const lineData: Pick<LineChartWidgetProps, "labels" | "series" | "unit"> = {
      labels,
      series: seriesCols.map((name) => ({
        name,
        values: rows.map((r) => toFiniteNumber(r[name]) ?? 0),
      })),
      unit,
    };
    return { status: "ready", data: lineData, error: null };
  }

  if (componentType === "comparison") {
    const numCols = dataset.columns.filter((c) => c.type === "number");
    const leftCol = mapping.left ?? numCols[0]?.name;
    const rightCol = mapping.right ?? numCols[1]?.name;
    const unit = inferMetricUnit(leftCol ? colMap.get(leftCol) : undefined, mapping, props);
    const first = rows[0];
    if (!first || !leftCol || !rightCol) {
      return {
        status: "empty",
        data: {
          leftLabel: mapping.leftLabel ?? leftCol ?? "Left",
          leftValue: null,
          rightLabel: mapping.rightLabel ?? rightCol ?? "Right",
          rightValue: null,
          unit,
        },
        error: null,
      };
    }
    const leftValue = toFiniteNumber(first[leftCol]);
    const rightValue = toFiniteNumber(first[rightCol]);
    let status: SemanticTone = "netral";
    let differenceLabel: string | undefined;
    if (leftValue !== null && rightValue !== null) {
      const diff = rightValue - leftValue;
      status = diff < 0 ? "bahaya" : diff > 0 ? "positif" : "netral";
      differenceLabel = formatDifference(diff, unit);
    }
    const cmp: Pick<
      ComparisonWidgetProps,
      "leftLabel" | "leftValue" | "rightLabel" | "rightValue" | "unit" | "differenceLabel" | "status"
    > = {
      leftLabel: mapping.leftLabel ?? leftCol,
      leftValue: leftValue ?? 0,
      rightLabel: mapping.rightLabel ?? rightCol,
      rightValue: rightValue ?? 0,
      unit,
      differenceLabel,
      status,
    };
    return {
      status: leftValue === null && rightValue === null ? "empty" : "ready",
      data: { ...cmp, leftValue, rightValue },
      error: null,
    };
  }

  if (componentType === "finding_list") {
    const labelCol = mapping.label ?? dataset.columns[0]?.name;
    const detailCol = mapping.detail ?? dataset.columns[1]?.name;
    const valCol = mapping.value;
    const catCol = mapping.category;
    const sevCol = mapping.severity;
    const items: FindingItem[] = rows.slice(0, 50).map((r, idx) => {
      const rawSev = sevCol ? String(r[sevCol] ?? "").toLowerCase() : "";
      const severity: FindingItem["severity"] =
        rawSev.includes("high") || rawSev.includes("tinggi")
          ? "tinggi"
          : rawSev.includes("low") || rawSev.includes("rendah")
            ? "rendah"
            : rawSev.includes("med") || rawSev.includes("sedang")
              ? "sedang"
              : "info";
      return {
        id: `${component.id}_${idx}`,
        label: labelCol ? String(r[labelCol] ?? "-") : `Item ${idx + 1}`,
        ...(catCol ? { category: String(r[catCol] ?? "") } : {}),
        severity,
        detail: detailCol ? String(r[detailCol] ?? "") : "",
        ...(valCol && toFiniteNumber(r[valCol]) !== null
          ? {
              amount: toFiniteNumber(r[valCol])!,
              unit: inferMetricUnit(colMap.get(valCol), mapping, props),
            }
          : {}),
      };
    });
    return {
      status: items.length > 0 ? "ready" : "empty",
      data: { items },
      error: null,
    };
  }

  if (componentType === "insight") {
    const summaryText =
      mapping.summary ??
      (rows[0] && mapping.label ? String(rows[0][mapping.label] ?? "") : `${dataset.name}: ${dataset.rows.length} rows.`);
    return {
      status: "ready",
      data: {
        summary: summaryText,
        tone: "netral" as SemanticTone,
        evidenceRef: `${dataset.name} v${dataset.version} (${dataset.rows.length} rows)`,
        highlights: [],
      },
      error: null,
    };
  }

  if (componentType === "source_detail") {
    return {
      status: "ready",
      data: {
        files: [
          {
            name: dataset.name,
            jenis: dataset.kind,
            rowCount: dataset.rows.length,
            status: "ready",
          },
        ],
        datasetVersion: `${dataset.name} v${dataset.version}`,
        formulaSummary: undefined,
        selfCheck: null,
      },
      error: null,
    };
  }

  if (componentType === "kpi_scorecard") {
    const metricCol = mapping.label ?? dataset.columns.find((c) => c.type === "string")?.name ?? dataset.columns[0]?.name;
    const actualCol = mapping.value ?? dataset.columns.find((c) => c.type === "number")?.name;
    if (!metricCol || !actualCol || !colMap.has(metricCol) || !colMap.has(actualCol)) {
      return { status: "error", data: null, error: "Scorecard requires valid metric and actual columns." };
    }
    const unit = inferMetricUnit(colMap.get(actualCol), mapping, props);
    const items: KpiScorecardItem[] = rows.slice(0, 30).map((r) => {
      const actual = toFiniteNumber(r[actualCol]) ?? 0;
      const target = toFiniteNumber(r[mapping.target ?? "target"]);
      const variance = toFiniteNumber(r[mapping.variance ?? "variance"]);
      const achievementPct = toFiniteNumber(r[mapping.achievement_pct ?? "achievement_pct"]);
      const rawStatus = String(r[mapping.status ?? "status"] ?? "");
      const status: KpiScorecardItem["status"] =
        rawStatus === "on_track" || rawStatus === "watch" || rawStatus === "off_track"
          ? rawStatus
          : target === null
            ? "no_target"
            : actual >= target
              ? "on_track"
              : "off_track";
      return {
        metric: String(r[metricCol] ?? "-"),
        actual,
        target,
        variance: variance ?? (target !== null ? new Decimal(actual).minus(target).toNumber() : null),
        achievementPct: achievementPct ?? (target && target !== 0 ? new Decimal(actual).div(new Decimal(target).abs()).times(100).toNumber() : null),
        status,
        unit,
      };
    });
    return {
      status: items.length > 0 ? "ready" : "empty",
      data: { items, unit },
      error: null,
    };
  }

  if (componentType === "pivot_table") {
    const rowCol = mapping.label ?? dataset.columns.find((c) => c.type === "string")?.name;
    const numCols =
      mapping.series?.length
        ? mapping.series.filter((n) => colMap.has(n))
        : mapping.columns?.length
          ? mapping.columns.filter((n) => colMap.has(n) && n !== rowCol)
          : dataset.columns.filter((c) => c.type === "number").map((c) => c.name);
    if (!rowCol || numCols.length === 0) {
      return { status: "error", data: null, error: "Pivot table requires a row dimension and numeric columns." };
    }
    const unit = inferMetricUnit(colMap.get(numCols[0]), mapping, props);
    const pivotRows: PivotTableRow[] = rows.slice(0, 100).map((r) => {
      const values: Record<string, number | null> = {};
      for (const col of numCols) {
        values[col] = toFiniteNumber(r[col]);
      }
      return {
        rowKey: String(r[rowCol] ?? "-"),
        values,
      };
    });
    return {
      status: pivotRows.length > 0 ? "ready" : "empty",
      data: {
        rowLabel: typeof props.rowLabel === "string" ? props.rowLabel : rowCol,
        columns: numCols,
        rows: pivotRows,
        unit,
        showTotals: props.showTotals !== false,
      },
      error: null,
    };
  }

  if (componentType === "variance_bridge") {
    const labelCol = mapping.label ?? "label";
    const unit = inferMetricUnit(colMap.get(mapping.delta ?? "delta") ?? colMap.get(mapping.end ?? "end"), mapping, props);
    const steps: VarianceBridgeStepProp[] = rows.slice(0, 30).map((r) => {
      const rawKind = String(r[mapping.kind ?? "kind"] ?? "positive");
      const kind: VarianceBridgeStepProp["kind"] =
        rawKind === "baseline" || rawKind === "positive" || rawKind === "negative" || rawKind === "total"
          ? rawKind
          : "positive";
      return {
        label: String(r[labelCol] ?? "-"),
        kind,
        delta: toFiniteNumber(r[mapping.delta ?? "delta"]) ?? 0,
        start: toFiniteNumber(r[mapping.start ?? "start"]) ?? 0,
        end: toFiniteNumber(r[mapping.end ?? "end"]) ?? 0,
      };
    });
    return {
      status: steps.length > 0 ? "ready" : "empty",
      data: { steps, unit },
      error: null,
    };
  }

  if (componentType === "action_proposal") {
    return { status: "empty", data: { items: [] }, error: null };
  }

  return { status: "error", data: null, error: `Unsupported component type "${componentType}".` };
}
