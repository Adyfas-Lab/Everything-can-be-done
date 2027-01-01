import {
  createElement,
  type ComponentProps,
  type ComponentType,
  type ReactElement,
} from "react";
import { ActionProposalWidget } from "@/components/ai/widgets/ActionProposalWidget";
import { BarChartWidget } from "@/components/ai/widgets/BarChartWidget";
import { ComparisonWidget } from "@/components/ai/widgets/ComparisonWidget";
import { DataTable } from "@/components/ai/widgets/DataTable";
import { FindingListWidget } from "@/components/ai/widgets/FindingListWidget";
import { InsightCard } from "@/components/ai/widgets/InsightCard";
import { InputFieldWidget } from "@/components/ai/widgets/InputFieldWidget";
import { KpiScorecardWidget } from "@/components/ai/widgets/KpiScorecardWidget";
import { LineChartWidget } from "@/components/ai/widgets/LineChartWidget";
import { MetricCard } from "@/components/ai/widgets/MetricCard";
import { PivotTableWidget } from "@/components/ai/widgets/PivotTableWidget";
import { SourceDetailWidget } from "@/components/ai/widgets/SourceDetailWidget";
import { VarianceBridgeWidget } from "@/components/ai/widgets/VarianceBridgeWidget";
import { ExecutiveSummaryTemplate } from "@/components/ai/templates/ExecutiveSummaryTemplate";
import { PricingStrategyTemplate } from "@/components/ai/templates/PricingStrategyTemplate";
import { ProfitAnalysisTemplate } from "@/components/ai/templates/ProfitAnalysisTemplate";
import { ReconciliationTemplate } from "@/components/ai/templates/ReconciliationTemplate";
import { SalesPerformanceTemplate } from "@/components/ai/templates/SalesPerformanceTemplate";
import type { TemplateComponentProps } from "@/components/ai/templates/TemplateLayout";
import type {
  TemplateKey,
  WidgetComponentType,
} from "./schemas";

export type WidgetPropsMap = {
  metric_card: ComponentProps<typeof MetricCard>;
  table: ComponentProps<typeof DataTable>;
  bar_chart: ComponentProps<typeof BarChartWidget>;
  line_chart: ComponentProps<typeof LineChartWidget>;
  comparison: ComponentProps<typeof ComparisonWidget>;
  finding_list: ComponentProps<typeof FindingListWidget>;
  insight: ComponentProps<typeof InsightCard>;
  action_proposal: ComponentProps<typeof ActionProposalWidget>;
  source_detail: ComponentProps<typeof SourceDetailWidget>;
  input_field: ComponentProps<typeof InputFieldWidget>;
  kpi_scorecard: ComponentProps<typeof KpiScorecardWidget>;
  pivot_table: ComponentProps<typeof PivotTableWidget>;
  variance_bridge: ComponentProps<typeof VarianceBridgeWidget>;
};

export const WIDGET_REGISTRY: {
  [K in WidgetComponentType]: ComponentType<WidgetPropsMap[K]>;
} = {
  metric_card: MetricCard,
  table: DataTable,
  bar_chart: BarChartWidget,
  line_chart: LineChartWidget,
  comparison: ComparisonWidget,
  finding_list: FindingListWidget,
  insight: InsightCard,
  action_proposal: ActionProposalWidget,
  source_detail: SourceDetailWidget,
  input_field: InputFieldWidget,
  kpi_scorecard: KpiScorecardWidget,
  pivot_table: PivotTableWidget,
  variance_bridge: VarianceBridgeWidget,
};

export function renderRegisteredWidget(
  componentType: WidgetComponentType,
  props: Record<string, unknown>,
): ReactElement {
  const Component = WIDGET_REGISTRY[componentType] as ComponentType<
    Record<string, unknown>
  >;
  return createElement(Component, props);
}

export const TEMPLATE_REGISTRY: Record<
  TemplateKey,
  ComponentType<TemplateComponentProps>
> = {
  executive_summary: ExecutiveSummaryTemplate,
  profit_analysis: ProfitAnalysisTemplate,
  reconciliation: ReconciliationTemplate,
  pricing_strategy: PricingStrategyTemplate,
  sales_performance: SalesPerformanceTemplate,
} as const;
