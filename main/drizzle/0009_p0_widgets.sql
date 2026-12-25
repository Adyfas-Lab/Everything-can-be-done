ALTER TABLE "canvas_components" DROP CONSTRAINT IF EXISTS "canvas_components_type_check";
ALTER TABLE "canvas_components" ADD CONSTRAINT "canvas_components_type_check" CHECK (
  "component_type" in (
    'metric_card',
    'table',
    'bar_chart',
    'line_chart',
    'comparison',
    'finding_list',
    'insight',
    'action_proposal',
    'source_detail',
    'input_field',
    'kpi_scorecard',
    'pivot_table',
    'variance_bridge'
  )
);
