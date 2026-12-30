"use client";

import { Maximize2, Trash2 } from "lucide-react";
import { PagesContext } from "./WorkspacePages";
import { FrameActions } from "./FrameActions";
import { useFrameControls } from "./useFrameControls";
import { ConnectionDialog } from "./ConnectionDialog";
import {
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { RecordFormWidget } from "@/components/ai/widgets/RecordFormWidget";
import type {
  CanvasFormDto,
  InputFieldData,
  InputFieldValue,
  ResolvedCanvasComponent,
} from "@/lib/ai-ui/schemas";
import { CANVAS_GRID_CLASS } from "@/lib/ai-ui/layout";
import {
  CanvasWidgetItem,
  type CanvasFileUploadHandler,
} from "./CanvasWidgetItem";
import { ConnectorLayer } from "./ConnectorLayer";
import { EmptyState, ErrorState } from "./StateViews";
import { CanvasLoadingSkeleton } from "./WorkspaceLoadingSkeleton";
import { useWorkspace } from "./WorkspaceContext";

const ENTER_DURATION_MS = 480;

async function uploadCanvasFile(
  file: File,
  workspaceId: string,
  threadId: string,
) {
  try {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("workspaceId", workspaceId);
    fd.append("threadId", threadId);
    const res = await fetch("/api/files", {
      method: "POST",
      body: fd,
    });
    const json = (await res.json()) as {
      file?: { id: string; nama: string; mime?: string; ukuran?: number };
      error?: string;
    };
    if (!res.ok || !json.file) {
      return {
        ok: false as const,
        error: json.error ?? "Gagal mengunggah file.",
      };
    }
    return {
      ok: true as const,
      ref: {
        file_id: json.file.id,
        filename: json.file.nama,
        mime_type: json.file.mime,
        size_bytes: json.file.ukuran,
      },
    };
  } catch (err) {
    return {
      ok: false as const,
      error: err instanceof Error ? err.message : "Gagal mengunggah file.",
    };
  }
}

function useEnteringIds(ids: string[]) {
  const seenRef = useRef<Set<string> | null>(null);
  const timersRef = useRef<number[]>([]);
  const [entering, setEntering] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (seenRef.current === null) {
      seenRef.current = new Set(ids);
      if (ids.length === 0) return;
      const raf = requestAnimationFrame(() => setEntering(new Set(ids)));
      const timer = window.setTimeout(
        () => setEntering(new Set()),
        ENTER_DURATION_MS,
      );
      timersRef.current.push(timer);
      return () => cancelAnimationFrame(raf);
    }
    const fresh = ids.filter((id) => !seenRef.current!.has(id));
    if (fresh.length === 0) return;
    fresh.forEach((id) => seenRef.current!.add(id));
    const raf = requestAnimationFrame(() => {
      setEntering((prev) => {
        const next = new Set(prev);
        fresh.forEach((id) => next.add(id));
        return next;
      });
    });
    const timer = window.setTimeout(() => {
      setEntering((prev) => {
        const next = new Set(prev);
        fresh.forEach((id) => next.delete(id));
        return next;
      });
    }, ENTER_DURATION_MS);
    timersRef.current.push(timer);
    return () => cancelAnimationFrame(raf);
  }, [ids]);

  useEffect(
    () => () => {
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
    },
    [],
  );

  return entering;
}

export function MultiFrameBoard() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const {
    snapshot,
    canvasLoading,
    canvasError,
    refreshWorkspace,
    selectTargets,
    setSidebarOpen,
  } = useWorkspace();

  const controls = useFrameControls();
  const view = useContext(PagesContext);
  const reading = !!(view?.mobile || controls.expanded);
  const [connect, setConnect] = useState<string[]>([]);
  const chosen = (snapshot?.components ?? []).filter((w) =>
    controls.selection.includes(w.id),
  );
  const inputs = chosen
    .filter((w) => w.component_type === "input_field")
    .map((w) => w.id);
  const targets = chosen.filter(
    (w) => w.dataset_id && w.component_type !== "input_field",
  );
  useEffect(() => {
    const els = containerRef.current?.querySelectorAll<HTMLElement>(
      "[data-component-id]",
    );
    els?.forEach((el) =>
      el.classList.toggle(
        "athena-selected",
        !controls.expanded &&
          controls.selection.includes(el.dataset.componentId!),
      ),
    );
  }, [controls.selection, controls.expanded, snapshot]);
  const frames = snapshot?.canvases ?? [];
  const components = snapshot?.components ?? [];
  const links = snapshot?.links ?? [];
  const forms = snapshot?.forms ?? [];
  const frameIds = frames.map((frame) => frame.id);
  const componentIds = components.map((comp) => comp.id);
  const enteringFrames = useEnteringIds(frameIds);
  const enteringComponents = useEnteringIds(componentIds);

  if (canvasLoading && !snapshot) {
    return (
      <div role="status" aria-live="polite" aria-busy="true" className="w-full">
        <CanvasLoadingSkeleton />
      </div>
    );
  }

  if (canvasError && !snapshot) {
    return (
      <div className="mx-auto w-[min(28rem,calc(100vw-32px))] py-16 md:max-w-[calc(100vw-344px)]">
        <ErrorState
          message={canvasError}
          onRetry={() => void refreshWorkspace()}
        />
      </div>
    );
  }

  if (frames.length === 0) {
    return (
      <div className="mx-auto w-[min(28rem,calc(100vw-32px))] py-16 md:max-w-[calc(100vw-344px)]">
        <EmptyState
          title="Belum ada frame kanvas"
          description="Lampirkan CSV/XLSX lewat chat, lalu minta Athena menyusun analisisnya."
        />
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative w-full space-y-5 pb-20">
      {connect.length > 0 && (
        <ConnectionDialog ids={connect} close={() => setConnect([])} />
      )}
      {frames.map((frame, frameIndex) => {
        const frameComponents = components
          .filter((comp) => comp.canvas_id === frame.id)
          .sort((a, b) => a.urutan - b.urutan);
        const frameForms = forms.filter((form) => form.canvas_id === frame.id);
        const formInputIds = new Set(
          frameForms.flatMap((form) =>
            form.inputs.map((input) => input.input_component_id),
          ),
        );
        const visibleComponents = frameComponents.filter(
          (comp) =>
            !(
              comp.component_type === "input_field" && formInputIds.has(comp.id)
            ),
        );
        const frameEntering = enteringFrames.has(frame.id);

        return (
          <section
            key={frame.id}
            hidden={!!controls.expanded && controls.expanded !== frame.id}
            data-frame-id={frame.id}
            onClick={(e) => controls.choose(e, frame.id)}
            onDragOver={(e) => {
              if (
                !reading &&
                e.dataTransfer.types.includes("application/x-athena")
              )
                e.preventDefault();
            }}
            onDrop={(e) => {
              if (reading) return;
              const target = (e.target as Element).closest<HTMLElement>(
                "[data-component-id]",
              )?.dataset.componentId;
              const src = e.dataTransfer.getData("application/x-athena");
              if (
                !target ||
                !src ||
                controls.disabled ||
                !components.some(
                  (w) => w.id === src && w.component_type === "input_field",
                ) ||
                !components.some((w) => w.id === target && w.dataset_id)
              )
                return;
              e.preventDefault();
              const ids = inputs.includes(src)
                ? [...inputs, target]
                : [src, target];
              selectTargets?.(ids);
              setSidebarOpen(true);
              setConnect(ids);
            }}
            aria-labelledby={`frame-title-${frame.id}`}
            data-canvas-interactive
            className={`relative z-20 rounded-2xl border border-line bg-surface p-4 sm:p-5 ${
              frameEntering ? "athena-enter" : ""
            }`}
            style={
              {
                translate: reading
                  ? "none"
                  : (frame.x ?? 0) + "px " + (frame.y ?? 0) + "px",
                zIndex: controls.selection.includes(frame.id) ? 25 : undefined,
                outline:
                  !controls.expanded && controls.selection.includes(frame.id)
                    ? "2px solid var(--accent)"
                    : undefined,
                "--enter-delay": Math.min(frameIndex, 6) * 55 + "ms",
              } as CSSProperties
            }
          >
            {!controls.expanded &&
              inputs.length > 0 &&
              targets.length === 1 &&
              targets[0].canvas_id === frame.id && (
                <button
                  disabled={controls.disabled}
                  className="mb-3 rounded-lg bg-accent-hover px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-strong"
                  onClick={() => setConnect([...inputs, targets[0].id])}
                >
                  Hubungkan {inputs.length} bidang ke {targets[0].title}
                </button>
              )}
            {!reading && controls.selection.includes(frame.id) && (
              <FrameActions
                name={frame.nama}
                disabled={controls.disabled}
                onExpand={() => controls.expand(frame.id)}
                onDelete={() => controls.remove(frame)}
              />
            )}
            {(canvasLoading || controls.saving) && (
              <div
                role="status"
                className="absolute right-4 top-1 z-30 rounded-md bg-surface-warm px-2 text-xs text-ink-secondary"
              >
                Memuat…
              </div>
            )}
            <header
              {...(reading ? {} : controls.handlers(frame))}
              title={
                reading
                  ? undefined
                  : frame.x == null
                    ? "Pilih kanvas. Fitur geser menunggu pembaruan database."
                    : "Geser kanvas atau Shift + klik untuk memilih beberapa"
              }
              className={
                (reading
                  ? ""
                  : frame.x == null
                    ? "cursor-pointer"
                    : "cursor-grab active:cursor-grabbing") +
                (reading ? "" : " touch-none select-none") +
                " mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3"
              }
            >
              <div className="min-w-0">
                <h2
                  id={`frame-title-${frame.id}`}
                  className="text-base font-medium tracking-tight text-ink"
                >
                  {frame.nama}
                </h2>
                {frame.deskripsi && (
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
                    {frame.deskripsi}
                  </p>
                )}
              </div>
              {view?.board && !controls.expanded ? (
                <div className="flex items-center gap-2">
                  {controls.selection.includes(frame.id) && (
                    <button
                      type="button"
                      disabled={controls.disabled}
                      aria-label="Hapus kanvas"
                      className="grid size-11 place-items-center rounded-xl border border-line"
                      onClick={() => controls.remove(frame)}
                    >
                      <Trash2 size={17} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-3 text-sm font-medium"
                    data-expand
                    aria-label={"Perluas " + frame.nama}
                    onClick={() => controls.expand(frame.id)}
                  >
                    <Maximize2 size={16} />
                    Perluas
                  </button>
                </div>
              ) : (
                <span className="shrink-0 text-xs font-normal text-ink-secondary tabular-nums">
                  {visibleComponents.length} widget
                  {frameForms.length > 0 ? ` · ${frameForms.length} form` : ""}
                </span>
              )}
            </header>

            <FrameContents
              frameId={frame.id}
              frameComponents={frameComponents}
              visibleComponents={visibleComponents}
              frameForms={frameForms}
              enteringComponents={enteringComponents}
            />
          </section>
        );
      })}

      {!reading && (
        <ConnectorLayer
          containerRef={containerRef}
          links={links}
          components={components}
        />
      )}
    </div>
  );
}

// Keep form and chart instances mounted across board and full-page navigation.
function FrameContents({
  frameId,
  frameComponents,
  visibleComponents,
  frameForms,
  enteringComponents,
}: {
  frameId: string;
  frameComponents: ResolvedCanvasComponent[];
  visibleComponents: ResolvedCanvasComponent[];
  frameForms: CanvasFormDto[];
  enteringComponents: ReadonlySet<string>;
}) {
  const {
    workspaceId,
    activeThreadId,
    decideAction,
    busyActionId,
    setInputValue,
    submitForm,
    reorderComponent,
    accountActive,
  } = useWorkspace();
  const stableUploadHandler: CanvasFileUploadHandler = (file) =>
    uploadCanvasFile(file, workspaceId, activeThreadId);
  return frameComponents.length === 0 && frameForms.length === 0 ? (
    <div className="rounded-xl border border-dashed border-line-strong bg-surface-warm px-4 py-8 text-center text-xs text-ink-secondary">
      Belum ada widget di frame ini.
    </div>
  ) : (
    <>
      {visibleComponents.length > 0 && (
        <div className={CANVAS_GRID_CLASS}>
          {visibleComponents.map((comp, index) => {
            const compEntering = enteringComponents.has(comp.id);
            return (
              <CanvasWidgetItem
                key={comp.id}
                comp={comp}
                frameId={frameId}
                index={index}
                canMoveUp={accountActive && index > 0}
                canMoveDown={
                  accountActive && index < visibleComponents.length - 1
                }
                accountActive={accountActive}
                busyActionId={busyActionId}
                entering={compEntering}
                enterDelay={Math.min(index, 8) * 45}
                onReorderComponent={reorderComponent}
                onDecide={decideAction}
                onSaveValue={setInputValue}
                onUploadFile={stableUploadHandler}
              />
            );
          })}
        </div>
      )}

      {frameForms.length > 0 && (
        <div
          className={`${visibleComponents.length > 0 ? "mt-5" : ""} space-y-4`}
        >
          {frameForms.map((form) => {
            const fieldComponents = [...form.inputs]
              .sort((a, b) => a.position - b.position)
              .map((input) =>
                frameComponents.find(
                  (comp) =>
                    comp.id === input.input_component_id &&
                    comp.component_type === "input_field",
                ),
              )
              .filter((comp): comp is ResolvedCanvasComponent => Boolean(comp));
            const fields = fieldComponents.map((comp) => ({
              id: comp.id,
              title: comp.title,
              data: comp.data as InputFieldData | undefined,
            }));
            const initialValues: Record<string, InputFieldValue> = {};
            for (const comp of fieldComponents) {
              const data = comp.data as InputFieldData | undefined;
              initialValues[comp.id] = data?.value ?? comp.input_value ?? null;
            }
            return (
              <RecordFormWidget
                key={form.id}
                formId={form.id}
                canvasId={form.canvas_id}
                title={form.title}
                description={form.description}
                submitLabel={form.submit_label}
                fields={fields}
                initialValues={initialValues}
                onSubmit={(values) =>
                  submitForm({
                    canvasId: form.canvas_id,
                    formId: form.id,
                    values,
                  })
                }
                onUploadFile={stableUploadHandler}
                disabled={!accountActive}
              />
            );
          })}
        </div>
      )}
    </>
  );
}
