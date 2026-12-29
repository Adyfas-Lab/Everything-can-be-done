"use client";

import { useState } from "react";
import {
  Database,
  Hand,
  MousePointer2,
  Redo2,
  RefreshCw,
  Undo2,
} from "lucide-react";
import { useWorkspace } from "./WorkspaceContext";

const iconProps = {
  className: "h-[15px] w-[15px]",
  strokeWidth: 1.75,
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

  const [tool, setTool] = useState<"select" | "drag">("select");
  const canSeed = accountActive && (snapshot?.files.length ?? 0) === 0;

  return (
    <>
      <div
        className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#E5E7EB] bg-white px-2 py-1 shadow-[0_4px_12px_rgba(0,0,0,0.08)]"
        role="toolbar"
        aria-label="Canvas tools"
      >
        <div
          role="group"
          aria-label="Selection and drag tools"
          className="flex items-center gap-1"
        >
          <button
            type="button"
            aria-pressed={tool === "select"}
            onClick={() => setTool("select")}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] leading-4 font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF] ${
              tool === "select"
                ? "bg-[#0066FF] text-white"
                : "text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
            }`}
          >
            <MousePointer2 {...iconProps} />
            <span>Select</span>
          </button>

          <button
            type="button"
            aria-pressed={tool === "drag"}
            onClick={() => setTool("drag")}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] leading-4 font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF] ${
              tool === "drag"
                ? "bg-[#0066FF] text-white"
                : "text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
            }`}
          >
            <Hand {...iconProps} />
            <span>Drag</span>
          </button>
        </div>

        <span className="h-4 w-px bg-[#E5E7EB]" aria-hidden="true" />

        <button
          type="button"
          disabled={!canUndoLayout}
          onClick={() => void undoLayout()}
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] leading-4 font-medium text-[#6B7280] transition-colors duration-150 hover:bg-[#F3F4F6] hover:text-[#111827] disabled:opacity-45"
        >
          <Undo2 {...iconProps} />
          <span className="hidden sm:inline">Undo</span>
        </button>

        <span className="h-4 w-px bg-[#E5E7EB]" aria-hidden="true" />

        <button
          type="button"
          disabled={!canRedoLayout}
          onClick={() => void redoLayout()}
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] leading-4 font-medium text-[#111827] transition-colors duration-150 hover:bg-[#F3F4F6] disabled:opacity-45"
        >
          <Redo2 {...iconProps} className="h-[15px] w-[15px] text-[#6B7280]" />
          <span className="hidden sm:inline">Redo</span>
        </button>

        <span className="h-4 w-px bg-[#E5E7EB]" aria-hidden="true" />

        <button
          type="button"
          onClick={() => {
            void refreshWorkspace();
            showToast("Canvas reloaded");
          }}
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] leading-4 font-medium text-[#111827] transition-colors duration-150 hover:bg-[#F3F4F6]"
        >
          <RefreshCw
            {...iconProps}
            className="h-[15px] w-[15px] text-[#6B7280]"
          />
          <span className="hidden sm:inline">Reload</span>
        </button>

        {canSeed && (
          <>
            <span className="h-4 w-px bg-[#E5E7EB]" aria-hidden="true" />
            <button
              type="button"
              onClick={() => void seedDemo()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-2.5 py-1 text-[12px] leading-4 font-medium text-[#0052CC] transition-colors duration-150 hover:bg-[#DBEAFE]"
            >
              <Database {...iconProps} />
              <span className="hidden sm:inline">Demo</span>
            </button>
          </>
        )}
      </div>

      {toastMessage && (
        <div
          className="fixed bottom-16 left-1/2 z-50 -translate-x-1/2 rounded-[10px] border border-[#E5E7EB] bg-[#111827] px-3.5 py-2 text-xs font-medium text-white shadow-md"
          role="status"
          aria-live="polite"
        >
          {toastMessage}
        </div>
      )}
    </>
  );
}