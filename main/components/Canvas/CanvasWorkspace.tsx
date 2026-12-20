"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import "@/styles/canvas/canvas-stage.css";
import "@/styles/canvas/canvas-cards.css";
import { CanvasCardView } from "./CanvasCardView";
import { CanvasChrome } from "./CanvasChrome";
import { useCanvasCards } from "./useCanvasCards";
import { useCanvasShortcuts } from "./useCanvasShortcuts";
import { useCanvasViewport } from "./useCanvasViewport";

export function CanvasWorkspace() {
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 1800);
  }, []);

  const {
    cards,
    setCards,
    selectedId,
    setSelectedId,
    addNote: addNoteAt,
    updateNote,
    deleteCard,
    deleteSelected,
  } = useCanvasCards(showToast);

  const {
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
  } = useCanvasViewport({ cards, setCards, setSelectedId, notify: showToast });

  const addNote = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    addNoteAt({
      x: (rect.width / 2 - offset.x) / zoom,
      y: (rect.height / 2 - offset.y) / zoom,
    });
    setTool("select");
  };

  const clearSelection = useCallback(() => setSelectedId(null), [setSelectedId]);
  useCanvasShortcuts({
    onEscape: clearSelection,
    onDelete: deleteSelected,
    onSetTool: setTool,
  });

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  return (
    <main className="workspace-canvas">
      <section
        ref={canvasRef}
        className={`canvas-viewport ${tool === "hand" ? "tool-hand" : "tool-select"} ${isPanning ? "is-panning" : ""}`}
        aria-label="Kanvas analisis"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
      >
        <div
          className="canvas-grid"
          style={{ backgroundPosition: `${offset.x}px ${offset.y}px` }}
        />
        <div className="canvas-title">
          <strong>Kanvas tanpa judul</strong>
          <span>· Tersimpan</span>
        </div>

        <div
          className="canvas-world"
          style={{
            transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) scale(${zoom})`,
          }}
        >
          {cards.map((card) => (
            <div
              className="canvas-object-position"
              key={card.id}
              style={{ left: card.x, top: card.y }}
            >
              <CanvasCardView
                card={card}
                selected={selectedId === card.id}
                onUpdateNote={updateNote}
                onDeleteNote={deleteCard}
              />
            </div>
          ))}
        </div>
      </section>

      <CanvasChrome
        tool={tool}
        zoom={zoom}
        selectedId={selectedId}
        toast={toast}
        onSelectTool={setTool}
        onAddNote={addNote}
        onMoreActions={() => showToast("Aksi kanvas lainnya segera hadir")}
        onZoomOut={() => zoomAt(zoom - 0.1)}
        onZoomIn={() => zoomAt(zoom + 0.1)}
        onFit={fitCanvas}
        onDeleteSelected={deleteSelected}
      />
    </main>
  );
}

export default CanvasWorkspace;
