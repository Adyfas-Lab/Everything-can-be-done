"use client";

import { Database, Redo2, RefreshCw, Undo2 } from "lucide-react";
import { useWorkspace } from "./WorkspaceContext";

const iconProps = {
  className: "h-4 w-4",
  strokeWidth: 1.5,
  "aria-hidden": true,
} as const;

export function CanvasToolbar() {
  const {
    canUndoLayout,
    canRedoLayout,
    undoLayout,
    redoLayout,
    refreshWorkspace,
    seedDemo,
    snapshot,
    accountActive,
    toastMessage,
    showToast,
  } = useWorkspace();

  const canSeed = accountActive && (snapshot?.files.length ?? 0) === 0;

  return (
    <>
      <div
        className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-xl border border-line bg-surface/95 p-1.5 shadow-[0_8px_24px_rgba(24,35,52,0.08)]"
        role="toolbar"
        aria-label="Alat kanvas"
      >
        <button
          type="button"
          disabled={!canUndoLayout}
          onClick={() => void undoLayout()}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-40"
        >
          <Undo2 {...iconProps} />
          <span className="hidden sm:inline">Urungkan</span>
        </button>

        <button
          type="button"
          disabled={!canRedoLayout}
          onClick={() => void redoLayout()}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-40"
        >
          <Redo2 {...iconProps} />
          <span className="hidden sm:inline">Ulangi</span>
        </button>

        <span className="h-5 w-px bg-line" aria-hidden="true" />

        <button
          type="button"
          onClick={() => {
            void refreshWorkspace();
            showToast("Kanvas diperbarui");
          }}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
        >
          <RefreshCw {...iconProps} />
          <span>Muat ulang</span>
        </button>

        {canSeed && (
          <button
            type="button"
            onClick={() => void seedDemo()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent-soft px-2.5 text-xs font-medium text-accent-hover transition-colors hover:bg-[#dbe9ff]"
          >
            <Database {...iconProps} />
            <span className="hidden sm:inline">Muat Demo</span>
          </button>
        )}
      </div>

      {toastMessage && (
        <div
          className="fixed bottom-16 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-line bg-ink px-3.5 py-2 text-xs font-medium text-white shadow-md"
          role="status"
          aria-live="polite"
        >
          {toastMessage}
        </div>
      )}
    </>
  );
}
