import type { ComponentType } from "react";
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const WIDGET_REGISTRY: Record<WidgetComponentType, ComponentType<any>> =
  {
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
  } as const;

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
