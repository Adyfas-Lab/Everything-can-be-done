"use client";

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  cameraWorldTransform,
  clampCameraScale,
  fitCanvas as resetCanvasCamera,
  getCamera,
  setCamera,
  subscribeCamera,
} from "@/lib/ai-ui/camera-store";
import { PageNavigation, type WorkspacePages } from "./WorkspacePages";
import { useWorkspace } from "./WorkspaceContext";

const SIDEBAR_SHIFT_PX = 176;
const DOT_GRID_SPACING = 20;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

export function CanvasViewport({
  children,
  view,
}: {
  children: ReactNode;
  view?: WorkspacePages;
}) {
  const reading = !!(view?.expanded || view?.mobile);
  const { sidebarOpen, activeTool, selectTargets } = useWorkspace();
  const viewportRef = useRef<HTMLElement | null>(null);
  const viewRef = view?.viewport;
  const worldRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    blankClick: boolean;
    startX: number;
    startY: number;
    startTx: number;
    startTy: number;
  } | null>(null);

  const [panning, setPanning] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);

  useEffect(() => {
    resetCanvasCamera();
  }, []);

  useEffect(() => {
    let rafId: number | null = null;
    const apply = () => {
      rafId = null;
      const current = getCamera();
      if (worldRef.current) {
        worldRef.current.style.transform = cameraWorldTransform(current);
      }
      if (gridRef.current) {
        const size = `${DOT_GRID_SPACING * current.scale}px ${DOT_GRID_SPACING * current.scale}px`;
        gridRef.current.style.backgroundSize = size;
        gridRef.current.style.backgroundPosition = `${current.tx}px ${current.ty}px`;
      }
    };
    const schedule = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(apply);
    };
    apply();
    const unsubscribe = subscribeCamera(schedule);
    return () => {
      unsubscribe();
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    if (reading) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.code !== "Space" ||
        event.repeat ||
        isEditableTarget(event.target)
      ) {
        return;
      }
      setSpaceHeld(true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") setSpaceHeld(false);
    };
    const onBlur = () => setSpaceHeld(false);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [reading]);

  useEffect(() => {
    if (reading) return;
    const viewport = (viewRef ?? viewportRef).current;
    if (!viewport) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const current = getCamera();
      if (event.ctrlKey || event.metaKey) {
        const nextScale = clampCameraScale(
          current.scale * (event.deltaY < 0 ? 1.08 : 1 / 1.08),
        );
        if (nextScale === current.scale) return;
        const rect = viewport.getBoundingClientRect();
        const shift = sidebarOpen && rect.width >= 768 ? SIDEBAR_SHIFT_PX : 0;
        const centerX = rect.left + rect.width / 2 + shift;
        const centerY = rect.top + rect.height / 2;
        const ratio = nextScale / current.scale;
        const nextTx =
          event.clientX -
          centerX -
          ratio * (event.clientX - centerX - current.tx);
        const nextTy =
          event.clientY -
          centerY -
          ratio * (event.clientY - centerY - current.ty);
        setCamera({
          scale: nextScale,
          tx: Math.round(nextTx * 100) / 100,
          ty: Math.round(nextTy * 100) / 100,
        });
        return;
      }
      setCamera({
        tx: current.tx - event.deltaX,
        ty: current.ty - event.deltaY,
      });
    };

    viewport.addEventListener("wheel", handleWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", handleWheel);
  }, [sidebarOpen, reading, viewRef]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    const target = event.target as HTMLElement | null;
    const isMiddle = event.button === 1;
    const isInteractive = Boolean(
      target?.closest(
        "[data-canvas-interactive], button, a, input, textarea, select, label, [role='button']",
      ),
    );
    const shouldPan =
      isMiddle ||
      activeTool === "hand" ||
      spaceHeld ||
      (event.button === 0 && !isInteractive);
    if (!shouldPan) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const current = getCamera();
    dragRef.current = {
      pointerId: event.pointerId,
      blankClick:
        event.button === 0 &&
        !isInteractive &&
        !target?.closest("[data-frame-id], [role=dialog]"),
      startX: event.clientX,
      startY: event.clientY,
      startTx: current.tx,
      startTy: current.ty,
    };
    setPanning(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (
      Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= 4
    )
      drag.blankClick = false;
    setCamera({
      tx: drag.startTx + (event.clientX - drag.startX),
      ty: drag.startTy + (event.clientY - drag.startY),
    });
  };

  const stopPanning = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (
      event.type === "pointerup" &&
      drag.blankClick &&
      Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 4
    )
      selectTargets?.([]);
    dragRef.current = null;
    setPanning(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handMode = activeTool === "hand" || spaceHeld;

  return (
    <main
      ref={view?.viewport ?? viewportRef}
      onScroll={
        reading && view
          ? (e) => view.saveScroll(e.currentTarget.scrollTop)
          : undefined
      }
      aria-label="Kanvas analisis"
      className={`athena-canvas-viewport ${
        panning ? "is-panning" : handMode ? "tool-hand" : "tool-select"
      }`}
      onClick={
        view?.board && !view.expanded
          ? (event) => {
              if (
                !(event.target as Element).closest(
                  "[data-frame-id], nav, button, a, input, select, textarea, dialog",
                )
              )
                selectTargets?.([]);
            }
          : undefined
      }
      onPointerDown={reading ? undefined : handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={stopPanning}
      onPointerCancel={stopPanning}
    >
      {view && (view.board || view.expanded) && <PageNavigation view={view} />}
      <div aria-hidden="true" ref={gridRef} className="athena-dot-grid" />
      <div ref={worldRef} className="athena-canvas-world">
        {children}
      </div>
    </main>
  );
}
