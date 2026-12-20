"use client";

import { useMemo } from "react";
import { X } from "lucide-react";
import {
  computeDefaultWorldPlacements,
  flattenCanvasWidgets,
} from "@/lib/ai-ui/layout";
import { TEMPLATE_REGISTRY } from "@/lib/ai-ui/registry";
import { CanvasNodeRenderer } from "./CanvasNodeRenderer";
import { useWorkspace } from "./WorkspaceContext";

export function CanvasRenderer() {
  const {
    canvasTree,
    snapshot,
    activeTemplateKey,
    viewMode,
    decideAction,
    busyActionId,
    cardPositions,
    selectedCardId,
    setSelectedCardId,
    notes,
    updateNote,
    deleteNote,
  } = useWorkspace();

  const widgets = useMemo(() => {
    if (!canvasTree) return [];
    return flattenCanvasWidgets(canvasTree.sections);
  }, [canvasTree]);

  const defaultPlacements = useMemo(
    () => computeDefaultWorldPlacements(widgets),
    [widgets],
  );

  if (viewMode === "template") {
    const TemplateComponent = TEMPLATE_REGISTRY[activeTemplateKey];
    return (
      <div
        className="athena-obj template-board"
        data-obj-id="template-board"
        style={{
          left: cardPositions["template-board"]?.x ?? 620,
          top: cardPositions["template-board"]?.y ?? 260,
        }}
      >
        <TemplateComponent
          snapshot={snapshot}
          tree={canvasTree}
          onDecide={decideAction}
          busyActionId={busyActionId}
        />
      </div>
    );
  }

  return (
    <>
      {widgets.map((widget) => {
        const placement = defaultPlacements[widget.id] ?? {
          x: 680,
          y: 320,
          width: 320,
        };
        const pos = cardPositions[widget.id] ?? {
          x: placement.x,
          y: placement.y,
        };
        const isSelected = selectedCardId === widget.id;

        return (
          <article
            key={widget.id}
            data-obj-id={widget.id}
            data-obj-x={pos.x}
            data-obj-y={pos.y}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedCardId(widget.id);
            }}
            className={`athena-obj ${isSelected ? "selected" : ""}`}
            style={{
              left: pos.x,
              top: pos.y,
              width: placement.width,
            }}
          >
            <CanvasNodeRenderer node={widget} embedded />
          </article>
        );
      })}

      {notes.map((note) => {
        const pos = cardPositions[note.id] ?? { x: note.x, y: note.y };
        const isSelected = selectedCardId === note.id;

        return (
          <article
            key={note.id}
            data-obj-id={note.id}
            data-obj-x={pos.x}
            data-obj-y={pos.y}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedCardId(note.id);
            }}
            className={`athena-obj note-obj ${isSelected ? "selected" : ""}`}
            style={{
              left: pos.x,
              top: pos.y,
            }}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-ink-secondary">
              <span>Catatan</span>
              <button
                type="button"
                aria-label="Hapus catatan"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteNote(note.id);
                }}
                className="grid h-6 w-6 place-items-center rounded-md text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
              >
                <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
            <textarea
              value={note.content}
              onChange={(e) => updateNote(note.id, e.target.value)}
              placeholder="Tulis catatan di sini..."
            />
          </article>
        );
      })}
    </>
  );
}
