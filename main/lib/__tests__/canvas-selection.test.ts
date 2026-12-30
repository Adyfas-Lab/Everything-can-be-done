import { expect, it, vi } from "vitest";
import { CanvasViewport } from "@/components/system/CanvasViewport";

const selectTargets = vi.hoisted(() => vi.fn());
vi.mock("@/components/system/WorkspaceContext", () => ({
  useWorkspace: () => ({ activeTool: "select", selectTargets }),
}));
vi.mock("@/lib/ai-ui/camera-store", () => ({
  getCamera: () => ({ scale: 1, tx: 0, ty: 0 }),
  setCamera: vi.fn(),
}));
// Exercise one pointer sequence per render without mounting a browser.
vi.mock("react", async (load) => ({
  ...(await load<typeof import("react")>()),
  useEffect: () => {},
  useRef: (current: unknown) => ({ current }),
  useState: (initial: unknown) => [initial, vi.fn()],
}));

it.each([
  ["blank click", 0, 0, "pointerup", false, true],
  ["small jitter", 0, 2, "pointerup", false, true],
  ["pan then return", 0, 40, "pointerup", false, false],
  ["cancelled pointer", 0, 0, "pointercancel", false, false],
  ["middle button", 1, 0, "pointerup", false, false],
  ["inside a frame", 0, 0, "pointerup", true, false],
] as const)("handles %s", (_name, button, distance, type, inside, clear) => {
  selectTargets.mockClear();
  const { props } = CanvasViewport({ children: null });
  const event = {
    pointerId: 1,
    clientX: 0,
    clientY: 0,
    button,
    target: { closest: () => (inside ? {} : null) },
    currentTarget: {
      setPointerCapture: vi.fn(),
      hasPointerCapture: () => false,
    },
    preventDefault: vi.fn(),
  };
  props.onPointerDown(event);
  props.onPointerMove({ ...event, clientX: distance });
  props.onPointerUp({ ...event, type });
  expect(selectTargets.mock.calls).toEqual(clear ? [[[]]] : []);
});
