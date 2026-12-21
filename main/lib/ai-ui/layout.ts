import { COMPONENT_CATALOG, isCatalogComponent } from "./catalog";
import type {
  CanvasNode,
  CanvasSize,
  CanvasWidgetNode,
  ResponsiveLayout,
} from "./schemas";

export const SIZE_TO_LAYOUT: Record<CanvasSize, ResponsiveLayout> = {
  penuh: {
    desktop: { columnSpan: 12, rowSpan: 1 },
    tablet: { columnSpan: 8, rowSpan: 1 },
    mobile: { columnSpan: 1, rowSpan: 1 },
  },
  setengah: {
    desktop: { columnSpan: 6, rowSpan: 1 },
    tablet: { columnSpan: 4, rowSpan: 1 },
    mobile: { columnSpan: 1, rowSpan: 1 },
  },
  sepertiga: {
    desktop: { columnSpan: 4, rowSpan: 1 },
    tablet: { columnSpan: 4, rowSpan: 1 },
    mobile: { columnSpan: 1, rowSpan: 1 },
  },
};

export function layoutForSize(size: CanvasSize): ResponsiveLayout {
  return SIZE_TO_LAYOUT[size] ?? SIZE_TO_LAYOUT.setengah;
}

const FALLBACK_LAYOUT: ResponsiveLayout = {
  desktop: { columnSpan: 6, rowSpan: 1 },
  tablet: { columnSpan: 8, rowSpan: 1 },
  mobile: { columnSpan: 1, rowSpan: 1 },
};

const DESKTOP_SPAN_CLASS: Record<number, string> = {
  1: "lg:col-span-1",
  2: "lg:col-span-2",
  3: "lg:col-span-3",
  4: "lg:col-span-4",
  5: "lg:col-span-5",
  6: "lg:col-span-6",
  7: "lg:col-span-7",
  8: "lg:col-span-8",
  9: "lg:col-span-9",
  10: "lg:col-span-10",
  11: "lg:col-span-11",
  12: "lg:col-span-12",
};

const TABLET_SPAN_CLASS: Record<number, string> = {
  1: "md:col-span-1",
  2: "md:col-span-2",
  3: "md:col-span-3",
  4: "md:col-span-4",
  5: "md:col-span-5",
  6: "md:col-span-6",
  7: "md:col-span-7",
  8: "md:col-span-8",
};

const ROW_SPAN_CLASS: Record<number, string> = {
  1: "row-span-1",
  2: "row-span-2",
  3: "row-span-3",
};

export function resolveWidgetLayout(
  layout: ResponsiveLayout | undefined,
  componentType: string,
): ResponsiveLayout {
  if (layout) return layout;
  if (isCatalogComponent(componentType)) {
    return COMPONENT_CATALOG[componentType].defaultLayout;
  }
  return FALLBACK_LAYOUT;
}

export function getWidgetGridClasses(
  layout: ResponsiveLayout | undefined,
  componentType: string,
): string {
  const resolved = resolveWidgetLayout(layout, componentType);
  const desktopCol = Math.max(1, Math.min(12, resolved.desktop.columnSpan));
  const tabletCol = Math.max(1, Math.min(8, resolved.tablet.columnSpan));
  const rowSpan = Math.max(1, Math.min(3, resolved.desktop.rowSpan));

  return [
    "col-span-1",
    TABLET_SPAN_CLASS[tabletCol] ?? "md:col-span-8",
    DESKTOP_SPAN_CLASS[desktopCol] ?? "lg:col-span-6",
    ROW_SPAN_CLASS[rowSpan] ?? "row-span-1",
  ].join(" ");
}

export const CANVAS_GRID_CLASS =
  "grid grid-cols-1 gap-4 md:grid-cols-8 lg:grid-cols-12";

export type CanvasCardPlacement = {
  x: number;
  y: number;
  width: number;
};

const DEFAULT_CARD_WIDTH: Record<string, number> = {
  metric_card: 295,
  bar_chart: 390,
  line_chart: 390,
  comparison: 340,
  insight: 300,
  table: 540,
  finding_list: 370,
  action_proposal: 380,
  source_detail: 520,
  input_field: 300,
};

export function getWidgetCardWidth(componentType: string): number {
  return DEFAULT_CARD_WIDTH[componentType] ?? 320;
}

export function flattenCanvasWidgets(nodes: CanvasNode[]): CanvasWidgetNode[] {
  const out: CanvasWidgetNode[] = [];
  for (const node of nodes) {
    if (node.kind === "widget") {
      out.push(node);
    } else {
      out.push(...flattenCanvasWidgets(node.children));
    }
  }
  return out;
}

/**
 * Computes clean non-overlapping spatial coordinates inside the 2200x1500
 * infinite canvas world, centered visually beside the floating sidebar.
 */
export function computeDefaultWorldPlacements(
  widgets: CanvasWidgetNode[],
): Record<string, CanvasCardPlacement> {
  const placements: Record<string, CanvasCardPlacement> = {};
  const startX = 640;
  const maxRowWidth = 1180;
  const gapX = 32;
  const gapY = 34;

  let cursorX = startX;
  let cursorY = 310;
  let rowMaxHeight = 0;

  const estimatedHeight = (type: string): number => {
    switch (type) {
      case "metric_card":
        return 245;
      case "comparison":
        return 235;
      case "bar_chart":
      case "line_chart":
        return 275;
      case "insight":
        return 220;
      case "table":
        return 330;
      case "finding_list":
        return 310;
      case "action_proposal":
        return 340;
      case "source_detail":
        return 270;
      default:
        return 240;
    }
  };

  for (const widget of widgets) {
    const width = getWidgetCardWidth(widget.component_type);
    const height = estimatedHeight(widget.component_type);

    if (cursorX > startX && cursorX - startX + width > maxRowWidth) {
      cursorX = startX;
      cursorY += rowMaxHeight + gapY;
      rowMaxHeight = 0;
    }

    placements[widget.id] = {
      x: cursorX,
      y: cursorY,
      width,
    };

    cursorX += width + gapX;
    rowMaxHeight = Math.max(rowMaxHeight, height);
  }

  return placements;
}
