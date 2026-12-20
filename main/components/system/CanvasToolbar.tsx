"use client";

import {
  Hand,
  LayoutGrid,
  LayoutTemplate,
  Maximize2,
  Minus,
  MousePointer2,
  Plus,
  RefreshCw,
  StickyNote,
} from "lucide-react";
import { useWorkspace } from "./WorkspaceContext";

const iconProps = {
  className: "h-4 w-4",
  strokeWidth: 1.5,
  "aria-hidden": true,
} as const;

export function CanvasToolbar() {
  const {
    activeTool,
    setActiveTool,
    addNote,
    resetCardPositions,
    viewMode,
    setViewMode,
    scale,
    zoomBy,
    fitCanvas,
    refreshWorkspace,
    toastMessage,
    showToast,
  } = useWorkspace();

  return (
    <>
      <div
        className="athena-toolbar"
        role="toolbar"
        aria-label="Alat kanvas"
      >
        <button
          type="button"
          className={activeTool === "select" ? "active" : undefined}
          onClick={() => {
            setActiveTool("select");
            showToast("Mode pilih aktif");
          }}
        >
          <MousePointer2 {...iconProps} />
          <span>Pilih</span>
        </button>

        <button
          type="button"
          className={activeTool === "hand" ? "active" : undefined}
          onClick={() => {
            setActiveTool("hand");
            showToast("Mode geser: seret kanvas untuk memindahkan");
          }}
        >
          <Hand {...iconProps} />
          <span>Geser</span>
        </button>

        <button
          type="button"
          aria-label="Tambah catatan"
          title="Tambah catatan"
          onClick={addNote}
        >
          <StickyNote {...iconProps} />
          <span>Catatan</span>
        </button>

        <span className="athena-toolbar-sep" />

        <button
          type="button"
          aria-label="Rapikan posisi kartu"
          title="Rapikan posisi kartu"
          onClick={resetCardPositions}
        >
          <LayoutGrid {...iconProps} />
        </button>

        <button
          type="button"
          aria-label={
            viewMode === "template"
              ? "Tampilkan tampilan kartu"
              : "Tampilkan tampilan template"
          }
          title={
            viewMode === "template"
              ? "Tampilkan tampilan kartu"
              : "Tampilkan tampilan template"
          }
          className={viewMode === "template" ? "active" : undefined}
          onClick={() => {
            const next = viewMode === "tree" ? "template" : "tree";
            setViewMode(next);
            showToast(
              next === "template"
                ? "Tampilan template aktif"
                : "Tampilan kartu aktif",
            );
          }}
        >
          <LayoutTemplate {...iconProps} />
        </button>

        <button
          type="button"
          aria-label="Muat ulang snapshot kanvas"
          title="Muat ulang snapshot kanvas"
          onClick={() => {
            void refreshWorkspace();
            showToast("Kanvas diperbarui");
          }}
        >
          <RefreshCw {...iconProps} />
        </button>
      </div>

      <div className="athena-canvas-controls" aria-label="Kontrol zoom">
        <button
          type="button"
          aria-label="Perkecil zoom"
          title="Perkecil zoom"
          onClick={() => zoomBy(-0.1)}
        >
          <Minus {...iconProps} />
        </button>
        <span className="athena-zoom-label" aria-live="polite">
          {Math.round(scale * 100)}%
        </span>
        <button
          type="button"
          aria-label="Perbesar zoom"
          title="Perbesar zoom"
          onClick={() => zoomBy(0.1)}
        >
          <Plus {...iconProps} />
        </button>
        <button
          type="button"
          aria-label="Paskan tampilan ke layar"
          title="Paskan tampilan ke layar"
          onClick={fitCanvas}
        >
          <Maximize2 {...iconProps} />
          <span>Pas</span>
        </button>
      </div>

      <div className="athena-hint">
        Seret area kosong untuk menggeser kanvas · Seret kartu untuk memindahkan
      </div>

      <div
        className={`athena-toast ${toastMessage ? "show" : ""}`}
        role="status"
        aria-live="polite"
      >
        {toastMessage ?? ""}
      </div>
    </>
  );
}
