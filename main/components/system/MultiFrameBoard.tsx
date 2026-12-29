"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { RecordFormWidget } from "@/components/ai/widgets/RecordFormWidget";
import type {
  InputFieldData,
  InputFieldValue,
  ResolvedCanvasComponent,
} from "@/lib/ai-ui/schemas";
import { CANVAS_GRID_CLASS } from "@/lib/ai-ui/layout";
import { CanvasWidgetItem, type CanvasFileUploadHandler } from "./CanvasWidgetItem";
import { ConnectorLayer } from "./ConnectorLayer";
import { EmptyState, ErrorState } from "./StateViews";
import { CanvasLoadingSkeleton } from "./WorkspaceLoadingSkeleton";
import { useWorkspace } from "./WorkspaceContext";

const ENTER_DURATION_MS = 480;

async function uploadCanvasFile(file: File) {
  try {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/files", {
      method: "POST",
      body: fd,
    });
    const json = (await res.json()) as {
      file?: { id: string; nama: string; mime?: string; ukuran?: number };
      error?: string;
    };
    if (!res.ok || !json.file) {
      return { ok: false as const, error: json.error ?? "Gagal mengunggah file." };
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

const stableUploadHandler: CanvasFileUploadHandler = uploadCanvasFile;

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
    decideAction,
    busyActionId,
    setInputValue,
    submitForm,
    reorderComponent,
    accountActive,
  } = useWorkspace();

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
          description="Lampirkan file CSV/XLSX lewat kolom chat di sidebar, lalu minta Athena menyusun analisis dan kanvasnya."
        />
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative w-full space-y-5 pb-20">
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
              comp.component_type === "input_field" &&
              formInputIds.has(comp.id)
            ),
        );
        const frameEntering = enteringFrames.has(frame.id);

        return (
          <section
            key={frame.id}
            aria-labelledby={`frame-title-${frame.id}`}
            data-canvas-interactive
            className={`relative z-20 rounded-2xl border border-line bg-surface p-4 shadow-[0_2px_10px_rgba(24,35,52,0.03)] sm:p-5 ${
              frameEntering ? "athena-enter" : ""
            }`}
            style={
              frameEntering
                ? ({
                    "--enter-delay": `${Math.min(frameIndex, 6) * 55}ms`,
                  } as CSSProperties)
                : undefined
            }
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
                {visibleComponents.length} komponen
                {frameForms.length > 0 ? ` · ${frameForms.length} form` : ""}
              </span>
            </header>

            {frameComponents.length === 0 && frameForms.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line-strong bg-surface-warm px-4 py-8 text-center text-xs text-ink-secondary">
                Belum ada komponen di frame ini.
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
                          frameId={frame.id}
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
                        .filter(
                          (comp): comp is ResolvedCanvasComponent =>
                            Boolean(comp),
                        );
                      const fields = fieldComponents.map((comp) => ({
                        id: comp.id,
                        title: comp.title,
                        data: comp.data as InputFieldData | undefined,
                      }));
                      const initialValues: Record<string, InputFieldValue> = {};
                      for (const comp of fieldComponents) {
                        const data = comp.data as InputFieldData | undefined;
                        initialValues[comp.id] =
                          data?.value ?? comp.input_value ?? null;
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
