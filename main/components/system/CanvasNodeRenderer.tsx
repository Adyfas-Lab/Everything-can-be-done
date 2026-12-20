"use client";

import type { CanvasNode } from "@/lib/ai-ui/schemas";
import { CanvasFrame } from "./CanvasFrame";
import { WidgetRenderer } from "./WidgetRenderer";

type CanvasNodeRendererProps = {
  node: CanvasNode;
  embedded?: boolean;
};

export function CanvasNodeRenderer({
  node,
  embedded = false,
}: CanvasNodeRendererProps) {
  if (node.kind === "section" || node.kind === "group") {
    return (
      <CanvasFrame
        title={node.title}
        description={node.description}
        variant={node.kind}
        collapsible={node.collapsible ?? true}
        defaultCollapsed={node.defaultCollapsed ?? false}
        loading={node.loading}
        error={node.error}
      >
        {node.children.map((child) => (
          <CanvasNodeRenderer key={child.id} node={child} />
        ))}
      </CanvasFrame>
    );
  }

  return <WidgetRenderer widget={node} embedded={embedded} />;
}
