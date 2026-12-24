"use client";

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { useWorkspace } from "./WorkspaceContext";

const MIN_SCALE = 0.5;
const MAX_SCALE = 1.6;
const SIDEBAR_SHIFT_PX = 180;

function clampScale(value: number): number {
  return Math.max(MIN_SCALE, Math.min(MAX_SCALE, Number(value.toFixed(2))));
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

export function CanvasViewport({ children }: { children: ReactNode }) {
  const { sidebarOpen, scale, tx, ty, setCamera, activeTool } = useWorkspace();
  const viewportRef = useRef<HTMLElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTx: number;
    startTy: number;
  } | null>(null);
  const cameraRef = useRef({ scale, tx, ty, sidebarOpen });

  useEffect(() => {
    cameraRef.current = { scale, tx, ty, sidebarOpen };
  }, [scale, tx, ty, sidebarOpen]);

  const [panning, setPanning] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);

  useEffect(() => {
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
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const current = cameraRef.current;
      if (event.ctrlKey || event.metaKey) {
        const nextScale = clampScale(
          current.scale * (event.deltaY < 0 ? 1.08 : 1 / 1.08),
        );
        if (nextScale === current.scale) return;
        const rect = viewport.getBoundingClientRect();
        const shift =
          current.sidebarOpen && rect.width >= 768 ? SIDEBAR_SHIFT_PX : 0;
        const centerX = rect.left + rect.width / 2 + shift;
        const centerY = rect.top + rect.height / 2;
        const ratio = nextScale / current.scale;
        const nextTx =
          event.clientX - centerX - ratio * (event.clientX - centerX - current.tx);
        const nextTy =
          event.clientY - centerY - ratio * (event.clientY - centerY - current.ty);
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
  }, [setCamera]);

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
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTx: cameraRef.current.tx,
      startTy: cameraRef.current.ty,
    };
    setPanning(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setCamera({
      tx: drag.startTx + (event.clientX - drag.startX),
      ty: drag.startTy + (event.clientY - drag.startY),
    });
  };

  const stopPanning = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setPanning(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handMode = activeTool === "hand" || spaceHeld;

  return (
    <main
      ref={viewportRef}
      aria-label="Kanvas analisis"
      className={`athena-canvas-viewport ${
        panning ? "is-panning" : handMode ? "tool-hand" : "tool-select"
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={stopPanning}
      onPointerCancel={stopPanning}
    >
      <div
        aria-hidden="true"
        className="athena-dot-grid"
        style={{
          backgroundSize: `${24 * scale}px ${24 * scale}px`,
          backgroundPosition: `${tx}px ${ty}px`,
        }}
      />
      <div
        className="athena-canvas-world"
        style={{
          transform: `translate(-50%, -50%) translate(${tx}px, ${ty}px) scale(${scale})`,
        }}
      >
        {children}
      </div>
    </main>
  );
}
