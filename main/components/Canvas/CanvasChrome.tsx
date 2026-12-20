"use client";

import type { Tool } from "./canvas-types";

type CanvasChromeProps = {
  tool: Tool;
  zoom: number;
  selectedId: string | null;
  toast: string;
  onSelectTool: (tool: Tool) => void;
  onAddNote: () => void;
  onMoreActions: () => void;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onFit: () => void;
  onDeleteSelected: () => void;
};

export function CanvasChrome({
  tool,
  zoom,
  selectedId,
  toast,
  onSelectTool,
  onAddNote,
  onMoreActions,
  onZoomOut,
  onZoomIn,
  onFit,
  onDeleteSelected,
}: CanvasChromeProps) {
  return (
    <>
      {/* <div className="canvas-hint">Drag empty space to pan · Select and drag a card to move · Ctrl + scroll to zoom</div> */}

      <div className="canvas-toolbar" role="toolbar" aria-label="Canvas tools">
        <button type="button" className={tool === "select" ? "active" : ""} onClick={() => onSelectTool("select")} title="Select tool">↖ <span>Select</span></button>
        <button type="button" className={tool === "hand" ? "active" : ""} onClick={() => onSelectTool("hand")} title="Hand tool">✋ <span>Hand</span></button>
        <button type="button" onClick={onAddNote} title="Add a note">✎ <span>Note</span></button>
        <span className="toolbar-separator" />
        <button type="button" onClick={onMoreActions} title="More tools">···</button>
      </div>

      <div className="canvas-controls" aria-label="Zoom controls">
        <button type="button" onClick={onZoomOut} aria-label="Zoom out">−</button>
        <span className="zoom-label">{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={onZoomIn} aria-label="Zoom in">+</button>
        <span className="control-separator" />
        <button type="button" onClick={onFit}>Fit</button>
      </div>

      {selectedId && (
        <button className="selection-action" type="button" onClick={onDeleteSelected}>
          Delete selected note
        </button>
      )}

      <div className={`canvas-toast${toast ? " show" : ""}`} role="status">{toast}</div>
    </>
  );
}
