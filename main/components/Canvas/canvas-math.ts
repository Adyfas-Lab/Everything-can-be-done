import { MAX_ZOOM, MIN_ZOOM, type Point } from "./canvas-types";

export function clampZoom(value: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

export function zoomedOffset(
  current: Point,
  anchorX: number,
  anchorY: number,
  ratio: number,
): Point {
  return {
    x: anchorX - (anchorX - current.x) * ratio,
    y: anchorY - (anchorY - current.y) * ratio,
  };
}
