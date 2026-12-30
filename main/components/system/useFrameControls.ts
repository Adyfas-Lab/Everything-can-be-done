import {
  useContext,
  useRef,
  useState,
  type PointerEvent,
  type MouseEvent,
} from "react";
import { PagesContext } from "./WorkspacePages";
import { getCamera } from "@/lib/ai-ui/camera-store";
import { useWorkspace } from "./WorkspaceContext";
import type { CanvasFrameDto } from "@/lib/ai-ui/schemas";

export function useFrameControls() {
  const {
    moveFrame,
    selection = [],
    selectTargets,
    setSidebarOpen,
    activeTool,
    accountActive,
    agentStatus,
    pendingQuestion,
    pendingApproval,
    sendMessage,
    canvasLoading,
  } = useWorkspace();
  const view = useContext(PagesContext);
  const [saving, setSaving] = useState(false);
  const drag = useRef<{
    startX: number;
    startY: number;
    el: HTMLElement;
    x: number;
    y: number;
  } | null>(null);
  const expanded = view?.expanded;
  function expand(id: string) {
    view?.expand(id);
  }
  function choose(e: MouseEvent, id: string) {
    if (expanded || (activeTool === "hand" && !view?.mobile) || !selectTargets)
      return;
    const el = e.target as Element;
    if (el.closest("button,a,input,textarea,select,label")) return;
    const target =
      el.closest<HTMLElement>("[data-component-id]")?.dataset.componentId ?? id;
    const next =
      e.shiftKey || e.metaKey || e.ctrlKey
        ? selection.includes(target)
          ? selection.filter((x) => x !== target)
          : [...selection, target]
        : [target];
    selectTargets(next.slice(0, 50));
    setSidebarOpen(true);
  }
  function handlers(frame: CanvasFrameDto) {
    const { id, x = 0, y = 0 } = frame;
    function reset() {
      if (!drag.current) return;
      drag.current.el.style.translate = x + "px " + y + "px";
      drag.current = null;
    }
    return {
      onPointerDown(e: PointerEvent<HTMLElement>) {
        if (
          e.button !== 0 ||
          expanded ||
          view?.mobile ||
          saving ||
          !moveFrame ||
          frame.x == null ||
          frame.y == null ||
          !accountActive ||
          e.currentTarget.closest(".tool-hand")
        )
          return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = {
          startX: e.clientX,
          startY: e.clientY,
          x,
          y,
          el: e.currentTarget.parentElement!,
        };
      },
      onPointerMove(e: PointerEvent<HTMLElement>) {
        const d = drag.current;
        if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
        d.x = x + Math.round((e.clientX - d.startX) / getCamera().scale);
        d.y = y + Math.round((e.clientY - d.startY) / getCamera().scale);
        d.el.style.translate = d.x + "px " + d.y + "px";
      },
      onPointerCancel: reset,
      onLostPointerCapture: reset,
      async onPointerUp() {
        const d = drag.current;
        if (!d) return;
        drag.current = null;
        if (Math.abs(x - d.x) + Math.abs(y - d.y) < 4) {
          d.el.style.translate = x + "px " + y + "px";
          return;
        }
        setSaving(true);
        try {
          if (!(await moveFrame?.(id, { x, y }, { x: d.x, y: d.y })))
            d.el.style.translate = x + "px " + y + "px";
        } finally {
          setSaving(false);
        }
      },
    };
  }
  function remove(frame: CanvasFrameDto) {
    view?.returnToChat();
    selectTargets?.([frame.id]);
    setSidebarOpen(true);
    void sendMessage(
      "Hapus kanvas “" +
        frame.nama +
        "” yang dipilih. Minta persetujuan saya dahulu.",
      { selection: [frame.id] },
    );
  }
  return {
    choose,
    selection,
    expanded,
    expand,
    remove,
    handlers,
    saving,
    disabled:
      !accountActive ||
      agentStatus === "berjalan" ||
      !!pendingQuestion ||
      !!pendingApproval ||
      canvasLoading ||
      saving,
  };
}
