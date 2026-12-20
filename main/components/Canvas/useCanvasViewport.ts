"use client";

import { useCallback, useRef, useState } from "react";
import type { Dispatch, PointerEvent, SetStateAction, WheelEvent } from "react";
import { clampZoom, zoomedOffset } from "./canvas-math";
import {
  DEFAULT_ZOOM,
  type CanvasCard,
  type DragState,
  type Point,
  type Tool,
} from "./canvas-types";

type CanvasViewportOptions = {
  cards: CanvasCard[];
  setCards: Dispatch<SetStateAction<CanvasCard[]>>;
  setSelectedId: (id: string | null) => void;
  notify: (message: string) => void;
};

export function useCanvasViewport({
  cards,
  setCards,
  setSelectedId,
  notify,
}: CanvasViewportOptions) {
  const [tool, setTool] = useState<Tool>("select");
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);

  const canvasRef = useRef<HTMLElement>(null);
  const dragRef = useRef<DragState | null>(null);

  const zoomAt = useCallback(
    (nextZoom: number, clientX?: number, clientY?: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();
      const centerX = clientX ?? rect.left + rect.width / 2;
      const centerY = clientY ?? rect.top + rect.height / 2;
      const anchorX = centerX - rect.left - rect.width / 2;
      const anchorY = centerY - rect.top - rect.height / 2;
      const next = clampZoom(nextZoom);
      const ratio = next / zoom;

      setOffset((current) => zoomedOffset(current, anchorX, anchorY, ratio));
      setZoom(next);
    },
    [zoom],
  );

  const handlePointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;

    const target = event.target as HTMLElement;
    const cardElement = target.closest<HTMLElement>("[data-card-id]");
    const cardId = cardElement?.dataset.cardId;

    if (tool === "select" && cardId) {
      const card = cards.find((item) => item.id === cardId);
      if (!card) return;

      setSelectedId(cardId);
      setIsPanning(false);
      dragRef.current = {
        type: "card",
        pointerId: event.pointerId,
        startPointer: { x: event.clientX, y: event.clientY },
        startOffset: offset,
        cardId,
        startCard: { x: card.x, y: card.y },
      };
    } else {
      setSelectedId(null);
      setIsPanning(true);
      dragRef.current = {
        type: "pan",
        pointerId: event.pointerId,
        startPointer: { x: event.clientX, y: event.clientY },
        startOffset: offset,
      };
    }

    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.startPointer.x;
    const dy = event.clientY - drag.startPointer.y;

    if (drag.type === "pan") {
      setOffset({
        x: drag.startOffset.x + dx,
        y: drag.startOffset.y + dy,
      });
      return;
    }

    if (drag.cardId && drag.startCard) {
      setCards((current) =>
        current.map((card) =>
          card.id === drag.cardId
            ? {
                ...card,
                x: drag.startCard!.x + dx / zoom,
                y: drag.startCard!.y + dy / zoom,
              }
            : card,
        ),
      );
    }
  };

  const handlePointerUp = (event: PointerEvent<HTMLElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      setIsPanning(false);
    }
  };

  const handleWheel = (event: WheelEvent<HTMLElement>) => {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      zoomAt(zoom + (event.deltaY < 0 ? 0.06 : -0.06), event.clientX, event.clientY);
    }
  };

  const fitCanvas = () => {
    setZoom(DEFAULT_ZOOM);
    setOffset({ x: 0, y: 0 });
    setSelectedId(null);
    notify("Tampilan kanvas direset");
  };

  return {
    tool,
    setTool,
    zoom,
    offset,
    isPanning,
    canvasRef,
    zoomAt,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleWheel,
    fitCanvas,
  };
}
