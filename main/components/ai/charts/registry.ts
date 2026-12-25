import type { ChartKind } from "@/lib/ai-ui/chart-spec";
import { buildChartConfiguration } from "./build-chart-config";

export const CHART_ADAPTER_REGISTRY: Record<
  ChartKind,
  {
    renderer: "chart.js";
    buildConfig: typeof buildChartConfiguration;
  }
> = {
  bar: { renderer: "chart.js", buildConfig: buildChartConfiguration },
  line: { renderer: "chart.js", buildConfig: buildChartConfiguration },
  variance_bridge: { renderer: "chart.js", buildConfig: buildChartConfiguration },
};
