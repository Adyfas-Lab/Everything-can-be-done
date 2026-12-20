"use client";

import { useWorkspace } from "./WorkspaceContext";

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
    auditOpen,
    setAuditOpen,
    toastMessage,
    showToast,
  } = useWorkspace();

  return (
    <>
      <div className="athena-toolbar athena-glass" role="toolbar" aria-label="Canvas tools">
        <button
          type="button"
          className={activeTool === "select" ? "active" : undefined}
          onClick={() => {
            setActiveTool("select");
            showToast("Mode Select aktif");
          }}
        >
          ↖ Select
        </button>

        <button
          type="button"
          className={activeTool === "hand" ? "active" : undefined}
          onClick={() => {
            setActiveTool("hand");
            showToast("Mode Hand: seret untuk geser canvas");
          }}
        >
          ✋ Hand
        </button>

        <button type="button" onClick={addNote}>
          ▤ Note
        </button>

        <span className="athena-toolbar-sep" />

        <button
          type="button"
          title="Rapikan posisi kartu"
          onClick={resetCardPositions}
        >
          ▦
        </button>

        <button
          type="button"
          className={viewMode === "template" ? "active" : undefined}
          title="Ubah tampilan Canvas Tree / Template"
          onClick={() => {
            const next = viewMode === "tree" ? "template" : "tree";
            setViewMode(next);
            showToast(
              next === "template"
                ? "Tampilan Template aktif"
                : "Tampilan Infinite Cards aktif",
            );
          }}
        >
          ◉
        </button>

        <button
          type="button"
          title="Muat ulang snapshot canvas"
          onClick={() => {
            void refreshWorkspace();
            showToast("Canvas diperbarui");
          }}
        >
          ↻
        </button>

        <button type="button" title="Tambah catatan cepat" onClick={addNote}>
          ＋
        </button>
      </div>

      <div className="athena-canvas-controls athena-glass">
        <button
          type="button"
          aria-label="Perkecil zoom"
          onClick={() => zoomBy(-0.1)}
        >
          −
        </button>
        <span className="athena-zoom-label">{Math.round(scale * 100)}%</span>
        <button
          type="button"
          aria-label="Perbesar zoom"
          onClick={() => zoomBy(0.1)}
        >
          ＋
        </button>
        <button type="button" onClick={fitCanvas}>
          Fit
        </button>
        <button
          type="button"
          aria-label="Audit dan aksi lainnya"
          onClick={() => setAuditOpen(!auditOpen)}
        >
          ···
        </button>
      </div>

      <div className="athena-hint">
        Drag empty space to pan · Select and drag a card to move · Use controls to zoom
      </div>

      <div className={`athena-toast ${toastMessage ? "show" : ""}`} role="status">
        {toastMessage ?? ""}
      </div>
    </>
  );
}
