import { z } from "zod";

export const BarChartModeSchema = z.enum(["grouped", "stacked", "horizontal"]);
export type BarChartMode = z.infer<typeof BarChartModeSchema>;

export const BarChartConfigSchema = z
  .object({
    mode: BarChartModeSchema.optional(),
    unit: z.enum(["rupiah", "persen", "angka"]).optional(),
    showLegend: z.boolean().optional(),
  })
  .strict();

export const LineChartConfigSchema = z
  .object({
    area: z.boolean().optional(),
    targetSeries: z.string().max(80).optional(),
    forecastStartIndex: z.number().int().min(0).optional(),
    unit: z.enum(["rupiah", "persen", "angka"]).optional(),
    showLegend: z.boolean().optional(),
  })
  .strict();

export type ChartKind = "bar" | "line" | "variance_bridge";

export type SemanticChartSeries = {
  name: string;
  values: Array<number | null>;
  role?: "actual" | "target" | "forecast" | "delta";
  dashed?: boolean;
  area?: boolean;
};

export type ChartModel = {
  kind: ChartKind;
  title: string;
  unit: "rupiah" | "persen" | "angka";
  labels: string[];
  series: SemanticChartSeries[];
  barMode?: BarChartMode;
  forecastStartIndex?: number;
  summaryText: string;
  tableColumns: string[];
  tableRows: Array<Array<string | number>>;
  floatingRanges?: Array<[number, number]>;
  deltaDirections?: Array<"baseline" | "positive" | "negative" | "total">;
};
