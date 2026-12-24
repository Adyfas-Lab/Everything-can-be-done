"use client";

import type { CSSProperties } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { WidgetCardShell } from "@/components/ai/widgets/WidgetState";
import { isCatalogComponent } from "@/lib/ai-ui/catalog";
import { getWidgetGridClasses } from "@/lib/ai-ui/layout";
import { WIDGET_REGISTRY } from "@/lib/ai-ui/registry";
import { resolvedComponentToWidgetProps } from "@/lib/ai-ui/resolver";
import type {
  ActionDecisionHandler,
  ResolvedCanvasComponent,
} from "@/lib/ai-ui/schemas";

type CanvasWidgetItemProps = {
  comp: ResolvedCanvasComponent;
  index: number;
  canMoveUp: boolean;
  canMoveDown: boolean;
  accountActive: boolean;
  busyActionId: string | null;
  entering: boolean;
  enterDelay: number;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDecide: ActionDecisionHandler;
  onSaveValue: (
    componentId: string,
    value: number | string | null,
  ) => Promise<{ ok: boolean; error?: string }>;
};

export function CanvasWidgetItem({
  comp,
  index,
  canMoveUp,
  canMoveDown,
  accountActive,
  busyActionId,
  entering,
  enterDelay,
  onMoveUp,
  onMoveDown,
  onDecide,
  onSaveValue,
}: CanvasWidgetItemProps) {
  void index;
  const gridClass = getWidgetGridClasses(comp.layout, comp.component_type);
  const showEmptyCard =
    comp.status === "empty" &&
    comp.component_type !== "input_field" &&
    comp.component_type !== "source_detail";
  const emptyMessage = comp.linked_from
    ? "Belum ada nilai dari input yang terhubung."
    : comp.source_key
      ? `Belum ada data untuk sumber ${comp.source_key}.`
      : "Belum ada sumber data atau link terhubung.";
  const WidgetComponent = isCatalogComponent(comp.component_type)
    ? WIDGET_REGISTRY[comp.component_type]
    : null;

  return (
    <div
      data-component-id={comp.id}
      data-canvas-interactive
      className={`${gridClass} flex flex-col gap-1.5 ${
        entering ? "athena-enter" : ""
      }`}
      style={
        entering
          ? ({ "--enter-delay": `${enterDelay}ms` } as CSSProperties)
          : undefined
      }
    >
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex min-w-0 items-center gap-1.5">
          {comp.linked_from && comp.component_type !== "input_field" && (
            <span className="inline-flex items-center rounded border border-accent/25 bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent-hover">
              Dari input
            </span>
          )}
          {comp.status === "error" && (
            <span className="inline-flex items-center rounded border border-danger/25 bg-danger-soft px-1.5 py-0.5 text-[11px] font-medium text-danger">
              Error
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={!canMoveUp}
            aria-label={`Pindah ${comp.title} ke atas`}
            title="Pindah ke atas"
            onClick={onMoveUp}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-surface text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-35"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!canMoveDown}
            aria-label={`Pindah ${comp.title} ke bawah`}
            title="Pindah ke bawah"
            onClick={onMoveDown}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-surface text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-35"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex-1">
        {comp.status === "error" ? (
          <WidgetCardShell
            title={comp.title}
            error={comp.error ?? "Gagal memuat komponen."}
          >
            {null}
          </WidgetCardShell>
        ) : showEmptyCard ? (
          <WidgetCardShell
            title={comp.title}
            empty
            emptyMessage={emptyMessage}
          >
            {null}
          </WidgetCardShell>
        ) : WidgetComponent ? (
          <WidgetComponent
            {...resolvedComponentToWidgetProps(comp, {
              onDecide,
              busyActionId,
              onSaveValue,
              disabled: !accountActive,
            })}
          />
        ) : (
          <WidgetCardShell
            title={comp.title}
            error={`Tipe komponen "${comp.component_type}" tidak dikenal.`}
          >
            {null}
          </WidgetCardShell>
        )}
      </div>
    </div>
  );
}
