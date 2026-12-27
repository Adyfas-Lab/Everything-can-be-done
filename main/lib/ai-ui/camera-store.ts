export type CanvasCamera = {
  scale: number;
  tx: number;
  ty: number;
};

export const CAMERA_MIN_SCALE = 0.5;
export const CAMERA_MAX_SCALE = 1.6;
export const CAMERA_DEFAULT: CanvasCamera = { scale: 1, tx: 0, ty: 0 };

export function clampCameraScale(value: number): number {
  return Math.max(
    CAMERA_MIN_SCALE,
    Math.min(CAMERA_MAX_SCALE, Number(value.toFixed(2))),
  );
}

let camera: CanvasCamera = { ...CAMERA_DEFAULT };
const listeners = new Set<() => void>();

export function getCamera(): CanvasCamera {
  return camera;
}

export function subscribeCamera(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setCamera(next: Partial<CanvasCamera>): void {
  const scale =
    next.scale !== undefined ? clampCameraScale(next.scale) : camera.scale;
  const tx = next.tx !== undefined ? next.tx : camera.tx;
  const ty = next.ty !== undefined ? next.ty : camera.ty;
  if (scale === camera.scale && tx === camera.tx && ty === camera.ty) return;
  camera = { scale, tx, ty };
  for (const listener of listeners) listener();
}

export function zoomBy(delta: number): void {
  setCamera({ scale: camera.scale + delta });
}

export function fitCanvas(): void {
  setCamera({ ...CAMERA_DEFAULT });
}

export function cameraWorldTransform(state: CanvasCamera): string {
  return `translate(-50%, -50%) translate(${state.tx}px, ${state.ty}px) scale(${state.scale})`;
}
