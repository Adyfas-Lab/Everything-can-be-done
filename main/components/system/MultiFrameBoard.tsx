"use client";

import { useRef } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { WidgetCardShell } from "@/components/ai/widgets/WidgetState";
import { isCatalogComponent } from "@/lib/ai-ui/catalog";
import { CANVAS_GRID_CLASS, getWidgetGridClasses } from "@/lib/ai-ui/layout";
import { WIDGET_REGISTRY } from "@/lib/ai-ui/registry";
import { resolvedComponentToWidgetProps } from "@/lib/ai-ui/resolver";
import { ConnectorLayer } from "./ConnectorLayer";
import { EmptyState, ErrorState, LoadingState } from "./StateViews";
import { useWorkspace } from "./WorkspaceContext";

export function MultiFrameBoard() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const {
    snapshot,
    canvasLoading,
    canvasError,
    refreshWorkspace,
    seedDemo,
    decideAction,
    busyActionId,
    setInputValue,
    reorderComponent,
    accountActive,
  } = useWorkspace();

  const frames = snapshot?.canvases ?? [];
  const components = snapshot?.components ?? [];
  const links = snapshot?.links ?? [];

  if (canvasLoading && !snapshot) {
    return (
      <div className="mx-auto max-w-4xl py-16">
        <LoadingState />
      </div>
    );
  }

  if (canvasError && !snapshot) {
    return (
      <div className="mx-auto max-w-4xl py-16">
        <ErrorState
          message={canvasError}
          onRetry={() => void refreshWorkspace()}
        />
      </div>
    );
  }

  if (frames.length === 0) {
    const canSeed = accountActive && (snapshot?.files.length ?? 0) === 0;
    return (
      <div className="mx-auto max-w-2xl py-16">
        <EmptyState
          title="Belum ada frame kanvas"
          description="Mulai percakapan di sidebar untuk menyusun analisis dan menambahkan frame beserta komponen. Anda juga bisa memuat data demo ke workspace kosong."
          actionLabel={canSeed ? "Muat Data Demo" : undefined}
          onAction={canSeed ? () => void seedDemo() : undefined}
        />
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative space-y-5 pb-20">
      {frames.map((frame) => {
        const frameComponents = components
          .filter((c) => c.canvas_id === frame.id)
          .sort((a, b) => a.urutan - b.urutan);

        return (
          <section
            key={frame.id}
            aria-labelledby={`frame-title-${frame.id}`}
            className="relative z-20 rounded-2xl border border-line bg-surface p-4 shadow-[0_2px_10px_rgba(24,35,52,0.03)] sm:p-5"
          >
            <header className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3">
              <div className="min-w-0">
                <h2
                  id={`frame-title-${frame.id}`}
                  className="text-base font-semibold tracking-tight text-ink"
                >
                  {frame.nama}
                </h2>
                {frame.deskripsi && (
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
                    {frame.deskripsi}
                  </p>
                )}
              </div>
              <span className="shrink-0 text-xs font-medium text-ink-secondary tabular-nums">
                {frameComponents.length} komponen
              </span>
            </header>

            {frameComponents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line-strong bg-surface-warm px-4 py-8 text-center text-xs text-ink-secondary">
                Belum ada komponen di frame ini.
              </div>
            ) : (
              <div className={CANVAS_GRID_CLASS}>
                {frameComponents.map((comp, index) => {
                  const gridClass = getWidgetGridClasses(
                    comp.layout,
                    comp.component_type,
                  );
                  const canMoveUp = accountActive && index > 0;
                  const canMoveDown =
                    accountActive && index < frameComponents.length - 1;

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
                      key={comp.id}
                      data-component-id={comp.id}
                      className={`${gridClass} flex flex-col gap-1.5`}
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
                            onClick={() =>
                              void reorderComponent(frame.id, comp.id, -1)
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-surface text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={!canMoveDown}
                            aria-label={`Pindah ${comp.title} ke bawah`}
                            title="Pindah ke bawah"
                            onClick={() =>
                              void reorderComponent(frame.id, comp.id, 1)
                            }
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
                              onDecide: decideAction,
                              busyActionId,
                              onSaveValue: setInputValue,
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
                })}
              </div>
            )}
          </section>
        );
      })}

      <ConnectorLayer
        containerRef={containerRef}
        links={links}
        components={components}
      />
    </div>
  );
}
