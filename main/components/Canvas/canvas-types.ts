export type Tool = "select" | "hand" | "note";
export type Point = { x: number; y: number };

export type CanvasCard = {
  id: string;
  kind: "metric" | "chart" | "insight" | "table" | "suggestion" | "note";
  x: number;
  y: number;
  title?: string;
  content?: string;
};

export type DragState = {
  type: "pan" | "card";
  pointerId: number;
  startPointer: Point;
  startOffset: Point;
  cardId?: string;
  startCard?: Point;
};

export const INITIAL_CARDS: CanvasCard[] = [
  { id: "metric", kind: "metric", x: -510, y: -225 },
  { id: "chart", kind: "chart", x: -180, y: -275 },
  { id: "insight", kind: "insight", x: 245, y: -220 },
  { id: "table", kind: "table", x: -390, y: 105 },
  { id: "suggestion", kind: "suggestion", x: 110, y: 145 },
];

export const DEFAULT_ZOOM = 0.78;
export const MIN_ZOOM = 0.35;
export const MAX_ZOOM = 1.8;
