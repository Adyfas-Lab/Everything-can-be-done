"use client";

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { EmptyState, ErrorState, LoadingState } from "./StateViews";
import { useWorkspace } from "./WorkspaceContext";

const INTERACTIVE_SELECTOR =
  'button, input, textarea, select, a, [contenteditable="true"]';

export function CanvasViewport({ children }: { children: ReactNode }) {
  const {
    canvasLoading,
    canvasError,
    canvasTree,
    scale,
    tx,
    ty,
    setCamera,
    zoomBy,
    activeTool,
    setSelectedCardId,
    moveCard,
    refreshWorkspace,
    seedDemo,
  } = useWorkspace();

  const canvasRef = useRef<HTMLElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef<
    | {
        mode: "pan";
        originX: number;
        originY: number;
        startTx: number;
        startTy: number;
      }
    | {
        mode: "card";
        cardId: string;
        originX: number;
        originY: number;
        startX: number;
        startY: number;
      }
    | null
  >(null);

  // Ctrl / Meta + wheel zoom
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        zoomBy(e.deltaY < 0 ? 0.06 : -0.06);
      }
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomBy]);

  function handlePointerDown(e: PointerEvent<HTMLElement>) {
    if (e.button !== 0) return;

    const target = e.target as HTMLElement | null;
    if (target?.closest(INTERACTIVE_SELECTOR)) {
      return;
    }

    const objEl = target?.closest<HTMLElement>("[data-obj-id]");

    if (objEl && activeTool === "select") {
      const cardId = objEl.dataset.objId;
      if (cardId) {
        const startX = Number(objEl.dataset.objX ?? parseFloat(objEl.style.left) ?? 0);
        const startY = Number(objEl.dataset.objY ?? parseFloat(objEl.style.top) ?? 0);
        setSelectedCardId(cardId);
        dragRef.current = {
          mode: "card",
          cardId,
          originX: e.clientX,
          originY: e.clientY,
          startX,
          startY,
        };
        setIsDragging(true);
        canvasRef.current?.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }
    }

    // Empty canvas click or Hand tool -> pan the world
    if (!objEl) {
      setSelectedCardId(null);
    }

    dragRef.current = {
      mode: "pan",
      originX: e.clientX,
      originY: e.clientY,
      startTx: tx,
      startTy: ty,
    };
    setIsDragging(true);
    canvasRef.current?.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: PointerEvent<HTMLElement>) {
    const current = dragRef.current;
    if (!current) return;

    if (current.mode === "card") {
      const nextX = Math.round(
        current.startX + (e.clientX - current.originX) / scale,
      );
      const nextY = Math.round(
        current.startY + (e.clientY - current.originY) / scale,
      );
      moveCard(current.cardId, { x: nextX, y: nextY });
    } else {
      const nextTx = current.startTx + (e.clientX - current.originX);
      const nextTy = current.startTy + (e.clientY - current.originY);
      setCamera({ tx: nextTx, ty: nextTy });
    }
  }

  function handlePointerEnd(e: PointerEvent<HTMLElement>) {
    if (!dragRef.current) return;
    dragRef.current = null;
    setIsDragging(false);
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Already released
    }
  }

  const hasContent = Boolean(canvasTree && canvasTree.sections.length > 0);

  return (
    <main
      ref={canvasRef}
      aria-label="Infinite canvas"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      className={`athena-canvas ${
        activeTool === "hand" ? "tool-hand" : "tool-select"
      } ${isDragging ? "dragging" : ""}`}
      style={{
        backgroundPosition: `${tx % 22}px ${ty % 22}px`,
      }}
    >
      {canvasLoading && !hasContent ? (
        <div className="flex h-full items-center justify-center p-6 md:pl-[376px]">
          <LoadingState />
        </div>
      ) : canvasError && !hasContent ? (
        <div className="flex h-full items-center justify-center p-6 md:pl-[376px]">
          <ErrorState
            message={canvasError}
            onRetry={() => void refreshWorkspace()}
          />
        </div>
      ) : !hasContent ? (
        <div className="flex h-full items-center justify-center p-6 md:pl-[376px]">
          <EmptyState
            actionLabel="Muat Data Demo"
            onAction={() => void seedDemo()}
          />
        </div>
      ) : (
        <div
          className="athena-world"
          style={{
            transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) scale(${scale})`,
          }}
        >
          {children}
        </div>
      )}
    </main>
  );
}
