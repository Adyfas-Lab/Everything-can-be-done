"use client";

import {
  Hand,
  Maximize2,
  Minus,
  MousePointer2,
  Plus,
  Redo2,
  RefreshCw,
  Undo2,
} from "lucide-react";
import {
  fitCanvas,
  zoomBy,
  setCamera,
  clampCameraScale,
} from "@/lib/ai-ui/camera-store";
import { useWorkspace } from "./WorkspaceContext";
import { useCanvasCamera } from "./useCanvasCamera";

const iconProps = {
  className: "h-4 w-4",
  strokeWidth: 1.5,
  "aria-hidden": true,
} as const;

export function CanvasToolbar() {
  const { scale } = useCanvasCamera();
  const {
    sidebarOpen,
    canUndoLayout,
    canRedoLayout,
    undoLayout,
    redoLayout,
    refreshWorkspace,
    activeTool,
    setActiveTool,
    toastMessage,
    showToast,
  } = useWorkspace();

  return (
    <>
      <div className="athena-toolbar" role="toolbar" aria-label="Alat kanvas">
        <button
          type="button"
          disabled={!canUndoLayout}
          onClick={() => void undoLayout()}
          title="Batalkan urutan layout"
        >
          <Undo2 {...iconProps} />
          <span className="hidden sm:inline">Urungkan</span>
        </button>

        <button
          type="button"
          disabled={!canRedoLayout}
          onClick={() => void redoLayout()}
          title="Ulangi urutan layout"
        >
          <Redo2 {...iconProps} />
          <span className="hidden sm:inline">Ulangi</span>
        </button>

        <span className="athena-toolbar-sep" aria-hidden="true" />

        <button
          type="button"
          className={activeTool === "select" ? "active" : undefined}
          aria-pressed={activeTool === "select"}
          onClick={() => setActiveTool("select")}
          title="Pilih komponen"
        >
          <MousePointer2 {...iconProps} />
          <span>Pilih</span>
        </button>

        <button
          type="button"
          className={activeTool === "hand" ? "active" : undefined}
          aria-pressed={activeTool === "hand"}
          onClick={() => setActiveTool("hand")}
          title="Geser kanvas (atau tahan Spasi)"
        >
          <Hand {...iconProps} />
          <span>Geser</span>
        </button>

        <span className="athena-toolbar-sep" aria-hidden="true" />

        <button
          type="button"
          onClick={() => {
            void refreshWorkspace();
            showToast("Kanvas diperbarui");
          }}
          title="Muat ulang snapshot kanvas"
        >
          <RefreshCw {...iconProps} />
          <span className="hidden sm:inline">Muat ulang</span>
        </button>
      </div>

      <div className="athena-canvas-controls" aria-label="Kontrol zoom">
        <button
          type="button"
          onClick={() => zoomBy(-0.1)}
          aria-label="Perkecil zoom"
          title="Perkecil zoom"
        >
          <Minus {...iconProps} />
        </button>
        <span className="athena-zoom-label" aria-live="polite">
          {Math.round(scale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => zoomBy(0.1)}
          aria-label="Perbesar zoom"
          title="Perbesar zoom"
        >
          <Plus {...iconProps} />
        </button>
        <button
          type="button"
          onClick={() => {
            const frames = Array.from(
              document.querySelectorAll("[data-frame-id]"),
              (el) => el.getBoundingClientRect(),
            );
            if (!frames.length) {
              fitCanvas();
              return;
            }
            const left = Math.min(...frames.map((f) => f.left)),
              right = Math.max(...frames.map((f) => f.right)),
              top = Math.min(...frames.map((f) => f.top)),
              bottom = Math.max(...frames.map((f) => f.bottom));
            const shift = sidebarOpen && innerWidth >= 768 ? 176 : 0;
            const world = document
              .querySelector(".athena-canvas-world")!
              .getBoundingClientRect();
            const next = clampCameraScale(
              Math.min(
                1,
                ((innerWidth - 2 * shift - 40) * scale) / (right - left),
                ((innerHeight - 180) * scale) / (bottom - top),
              ),
            );
            setCamera({
              scale: next,
              tx:
                (((world.left + world.right - left - right) / 2) * next) /
                scale,
              ty:
                (((world.top + world.bottom - top - bottom) / 2) * next) /
                scale,
            });
            showToast("Tampilan disesuaikan");
          }}
          title="Paskan tampilan ke awal"
        >
          <Maximize2 {...iconProps} />
          <span>Pas</span>
        </button>
      </div>

      <div
        className={`athena-toast${toastMessage ? " show" : ""}`}
        role="status"
        aria-live="polite"
      >
        {toastMessage}
      </div>
    </>
  );
}
