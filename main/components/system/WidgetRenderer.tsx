"use client";

import { UnknownWidgetFallback } from "@/components/ai/widgets/WidgetState";
import { isCatalogComponent } from "@/lib/ai-ui/catalog";
import { getWidgetGridClasses } from "@/lib/ai-ui/layout";
import { WIDGET_REGISTRY } from "@/lib/ai-ui/registry";
import type { CanvasWidgetNode } from "@/lib/ai-ui/schemas";
import { useWorkspace } from "./WorkspaceContext";

type WidgetRendererProps = {
  widget: CanvasWidgetNode;
  embedded?: boolean;
};

export function WidgetRenderer({
  widget,
  embedded = false,
}: WidgetRendererProps) {
  const { decideAction, busyActionId } = useWorkspace();
  const content = !isCatalogComponent(widget.component_type) ? (
    <UnknownWidgetFallback
      componentType={widget.component_type}
      title={widget.title}
    />
  ) : (
    (() => {
      const Component = WIDGET_REGISTRY[widget.component_type];
      return (
        <Component
          {...widget.props}
          {...(widget.component_type === "action_proposal"
            ? { onDecide: decideAction, busyActionId }
            : {})}
          loading={widget.loading}
          error={widget.error}
        />
      );
    })()
  );

  if (embedded) {
    return content;
  }

  const gridClass = getWidgetGridClasses(widget.layout, widget.component_type);
  return (
    <div className={gridClass} data-widget-id={widget.id}>
      {content}
    </div>
  );
}
