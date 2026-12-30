"use client";

import { DragPort } from "./DragPort";
import { memo, useMemo, type CSSProperties } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import {
  WidgetAppearanceProvider,
  WidgetCardShell,
} from "@/components/ai/widgets/WidgetState";
import { isCatalogComponent } from "@/lib/ai-ui/catalog";
import { getWidgetGridClasses } from "@/lib/ai-ui/layout";
import { WIDGET_REGISTRY } from "@/lib/ai-ui/registry";
import { resolvedComponentToWidgetProps } from "@/lib/ai-ui/resolver";
import type {
  ActionDecisionHandler,
  InputFieldValue,
  ResolvedCanvasComponent,
} from "@/lib/ai-ui/schemas";

export type CanvasFileUploadHandler = (file: File) => Promise<
  | {
      ok: true;
      ref: {
        file_id: string;
        filename: string;
        mime_type?: string;
        size_bytes?: number;
      };
    }
  | { ok: false; error: string }
>;

type CanvasWidgetItemProps = {
  comp: ResolvedCanvasComponent;
  frameId: string;
  index: number;
  canMoveUp: boolean;
  canMoveDown: boolean;
  accountActive: boolean;
  busyActionId: string | null;
  entering: boolean;
  enterDelay: number;
  onReorderComponent: (
    canvasId: string,
    componentId: string,
    delta: -1 | 1,
  ) => Promise<void>;
  onDecide: ActionDecisionHandler;
  onSaveValue: (
    componentId: string,
    value: InputFieldValue,
  ) => Promise<{ ok: boolean; error?: string }>;
  onUploadFile?: CanvasFileUploadHandler;
};

export const CanvasWidgetItem = memo(function CanvasWidgetItem({
  comp,
  frameId,
  index,
  canMoveUp,
  canMoveDown,
  accountActive,
  busyActionId,
  entering,
  enterDelay,
  onReorderComponent,
  onDecide,
  onSaveValue,
  onUploadFile,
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
  const widgetProps = useMemo(
    () =>
      WidgetComponent
        ? resolvedComponentToWidgetProps(comp, {
            onDecide,
            busyActionId,
            onSaveValue,
            onUploadFile,
            disabled: !accountActive,
          })
        : null,
    [
      WidgetComponent,
      comp,
      onDecide,
      busyActionId,
      onSaveValue,
      onUploadFile,
      accountActive,
    ],
  );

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
      <div
        data-widget-tools
        className="flex items-center justify-between gap-2 px-0.5"
      >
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
          {comp.component_type === "input_field" && <DragPort id={comp.id} />}
          <button
            type="button"
            disabled={!canMoveUp}
            aria-label={`Pindah ${comp.title} ke atas`}
            title="Pindah ke atas"
            onClick={() => void onReorderComponent(frameId, comp.id, -1)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-surface text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-35"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!canMoveDown}
            aria-label={`Pindah ${comp.title} ke bawah`}
            title="Pindah ke bawah"
            onClick={() => void onReorderComponent(frameId, comp.id, 1)}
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
            appearance={comp.appearance}
            error={comp.error ?? "Gagal memuat komponen."}
          >
            {null}
          </WidgetCardShell>
        ) : showEmptyCard ? (
          <WidgetCardShell
            title={comp.title}
            appearance={comp.appearance}
            empty
            emptyMessage={emptyMessage}
          >
            {null}
          </WidgetCardShell>
        ) : WidgetComponent && widgetProps ? (
          <WidgetAppearanceProvider appearance={comp.appearance}>
            <WidgetComponent {...widgetProps} />
          </WidgetAppearanceProvider>
        ) : (
          <WidgetCardShell
            title={comp.title}
            appearance={comp.appearance}
            error={`Tipe komponen "${comp.component_type}" tidak dikenal.`}
          >
            {null}
          </WidgetCardShell>
        )}
      </div>
    </div>
  );
});
