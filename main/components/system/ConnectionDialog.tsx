"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useWorkspace } from "./WorkspaceContext";
type Source = {
  id: string;
  name: string;
  columns: string[];
  version: number;
  rowCount: number;
};
async function connect(
  threadId: string,
  ids: string[],
  save?: unknown,
  signal?: AbortSignal,
) {
  const response = await fetch("/api/workspace/connections", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({
      threadId,
      inputs: ids.slice(0, -1),
      target: ids.at(-1),
      save,
    }),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error ?? "Periksa koneksi.");
  return data;
}
export function ConnectionDialog({
  ids,
  close,
}: {
  ids: string[];
  close: () => void;
}) {
  const { activeThreadId, snapshot, refreshWorkspace } = useWorkspace();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [sources, set] = useState<Source[]>([]),
    [index, choose] = useState(0),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const source = sources[index];
  const name = (id: string) =>
    snapshot?.components.find((w) => w.id === id)?.title ?? "Komponen";
  useEffect(() => {
    ref.current?.showModal();
    const controller = new AbortController();
    connect(activeThreadId, ids, undefined, controller.signal)
      .then((d) => set(d.sources))
      .catch((e) => {
        if (!controller.signal.aborted) fail(e.message);
      });
    return () => controller.abort();
  }, [activeThreadId, ids]);
  return (
    <dialog
      ref={ref}
      onClose={close}
      onClick={(e) => {
        if (e.target === ref.current) ref.current.close();
      }}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      className="m-auto w-96 max-w-[calc(100%-1.5rem)] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-xl bg-white p-5 text-sm shadow-xl backdrop:bg-black/25"
    >
      <form
        key={index}
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          fail("");
          wait(true);
          try {
            await connect(activeThreadId, ids, {
              source: source.id,
              version: source.version,
              rowCount: source.rowCount,
              mode: data.get("mode") ?? "keep",
              columns: data.getAll("column"),
            });
            await refreshWorkspace();
            close();
          } catch (e) {
            fail(e instanceof Error ? e.message : "Koneksi gagal.");
            wait(false);
          }
        }}
      >
        <h2 id={titleId} className="font-semibold">
          Hubungkan ke {name(ids[ids.length - 1])}
        </h2>
        {source && (
          <>
            <label className="block">
              Sumber
              <select
                className="block w-full rounded border p-2"
                value={index}
                onChange={(e) => choose(Number(e.target.value))}
              >
                {sources.map((s, i) => (
                  <option key={s.id} value={i}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            {ids.slice(0, -1).map((id) => (
              <label key={id} className="block">
                {name(id)}
                <select
                  required
                  className="block w-full rounded border p-2"
                  name="column"
                >
                  <option value="">Pilih kolom</option>
                  {source.columns.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            ))}
            {source.rowCount > 0 && (
              <fieldset className="space-y-2">
                <legend>
                  Ada {source.rowCount} baris. Analisis terkait mengikuti data
                  yang tersisa.
                </legend>
                <label className="block">
                  <input required type="radio" name="mode" value="keep" />{" "}
                  Pertahankan riwayat (disarankan)
                </label>
                <label className="block">
                  <input required type="radio" name="mode" value="replace" />{" "}
                  Arsipkan dan mulai dari kosong
                </label>
              </fieldset>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="text-red-600">
            {error}
          </p>
        )}
        <div className="flex justify-between gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={close}
            className="min-h-10 rounded-lg border border-line px-3 py-2 font-medium text-ink-secondary hover:bg-surface-hover max-md:min-h-11"
          >
            Batal
          </button>
          <button
            disabled={!source || busy}
            className="min-h-10 rounded-lg bg-accent-hover px-3 py-2 font-medium text-white disabled:opacity-50 max-md:min-h-11"
          >
            {busy ? "Menyimpan…" : "Hubungkan"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
