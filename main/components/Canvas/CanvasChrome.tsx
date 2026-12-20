"use client";

import {
  Hand,
  Maximize2,
  Minus,
  MoreHorizontal,
  MousePointer2,
  Plus,
  StickyNote,
  Trash2,
} from "lucide-react";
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

const iconProps = {
  className: "h-4 w-4",
  strokeWidth: 1.5,
  "aria-hidden": true,
} as const;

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
      <div className="canvas-toolbar" role="toolbar" aria-label="Alat kanvas">
        <button
          type="button"
          className={tool === "select" ? "active" : ""}
          onClick={() => onSelectTool("select")}
          title="Pilih dan geser kartu"
        >
          <MousePointer2 {...iconProps} />
          <span>Pilih</span>
        </button>
        <button
          type="button"
          className={tool === "hand" ? "active" : ""}
          onClick={() => onSelectTool("hand")}
          title="Geser kanvas"
        >
          <Hand {...iconProps} />
          <span>Geser</span>
        </button>
        <button type="button" onClick={onAddNote} title="Tambah catatan">
          <StickyNote {...iconProps} />
          <span>Catatan</span>
        </button>
        <span className="toolbar-separator" />
        <button type="button" onClick={onMoreActions} title="Alat lainnya" aria-label="Alat lainnya">
          <MoreHorizontal {...iconProps} />
        </button>
      </div>

      <div className="canvas-controls" aria-label="Kontrol zoom">
        <button type="button" onClick={onZoomOut} aria-label="Perkecil zoom" title="Perkecil zoom">
          <Minus {...iconProps} />
        </button>
        <span className="zoom-label">{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={onZoomIn} aria-label="Perbesar zoom" title="Perbesar zoom">
          <Plus {...iconProps} />
        </button>
        <span className="control-separator" />
        <button type="button" onClick={onFit} title="Paskan tampilan ke layar">
          <Maximize2 {...iconProps} />
          <span>Pas</span>
        </button>
      </div>

      {selectedId && (
        <button
          className="selection-action"
          type="button"
          onClick={onDeleteSelected}
        >
          <Trash2 {...iconProps} />
          <span>Hapus catatan</span>
        </button>
      )}

      <div
        className={`canvas-toast${toast ? " show" : ""}`}
        role="status"
        aria-live="polite"
      >
        {toast}
      </div>
    </>
  );
}
