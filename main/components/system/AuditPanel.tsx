"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { useWorkspace } from "./WorkspaceContext";

export function AuditPanel() {
  const { auditOpen, setAuditOpen, snapshot, undoAudit } = useWorkspace();
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!auditOpen) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeButtonRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAuditOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
    };
  }, [auditOpen, setAuditOpen]);

  if (!auditOpen) return null;

  const logs = snapshot?.auditLogs ?? [];

  return (
    <>
      <div
        aria-hidden="true"
        onClick={() => setAuditOpen(false)}
        className="fixed inset-0 z-39 bg-slate-900/15"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed top-[68px] right-4 bottom-20 z-40 flex w-[min(92vw,380px)] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_12px_32px_rgba(24,35,52,0.12)]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-sm leading-snug font-medium text-ink"
            >
              Log audit
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed font-normal text-ink-secondary">
              Riwayat perubahan data dan aksi undo
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => setAuditOpen(false)}
            aria-label="Tutup log audit"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink max-md:min-h-11 max-md:min-w-11"
          >
            <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <div className="athena-scrollbar min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4">
          {logs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line-strong bg-surface-warm p-4 text-center text-xs leading-relaxed text-ink-secondary">
              Belum ada perubahan yang tercatat di log audit.
            </div>
          ) : (
            logs.map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl border border-line bg-surface-warm p-3 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium text-ink">{entry.aksi}</span>
                  <span className="shrink-0 text-xs font-normal text-ink-muted">
                    {entry.actor}
                  </span>
                </div>

                <div className="mt-1 text-xs text-ink-secondary">
                  Target:{" "}
                  <span className="font-medium text-ink">{entry.target}</span>
                </div>

                {entry.sebelum && (
                  <div className="mt-2 rounded-lg border border-line bg-surface p-2 text-xs text-ink-secondary">
                    <div className="font-medium text-ink-muted">Sebelum</div>
                    <div className="mt-0.5 font-mono break-all">
                      {JSON.stringify(entry.sebelum)}
                    </div>
                  </div>
                )}

                {entry.sesudah && (
                  <div className="mt-1.5 rounded-lg border border-line bg-surface p-2 text-xs text-ink-secondary">
                    <div className="font-medium text-ink-muted">Sesudah</div>
                    <div className="mt-0.5 font-mono break-all">
                      {JSON.stringify(entry.sesudah)}
                    </div>
                  </div>
                )}

                <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-ink-muted">
                  <span className="tabular-nums">{entry.createdAt}</span>
                  {entry.undoneAt ? (
                    <span className="font-medium text-warning">
                      Sudah dibatalkan
                    </span>
                  ) : entry.undoSnapshot ? (
                    <button
                      type="button"
                      onClick={() => void undoAudit(entry.id)}
                      className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-medium text-accent transition-colors hover:border-accent/30 hover:bg-accent-soft"
                    >
                      Batalkan
                    </button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </>
  );
}
