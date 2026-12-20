"use client";

import { useEffect } from "react";
import { CloseIcon } from "@/components/Sidebar/sidebar-icons";
import { useWorkspace } from "./WorkspaceContext";

export function AuditPanel() {
  const { auditOpen, setAuditOpen, snapshot, undoAudit } = useWorkspace();

  useEffect(() => {
    if (!auditOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAuditOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [auditOpen, setAuditOpen]);

  if (!auditOpen) return null;

  const logs = snapshot?.auditLogs ?? [];

  return (
    <aside
      role="dialog"
      aria-label="Panel Audit Log"
      className="fixed top-[68px] right-4 bottom-20 z-40 flex w-[min(92vw,380px)] flex-col overflow-hidden rounded-[18px] border border-[#dce3ed] bg-white/95 shadow-[0_14px_40px_rgba(24,35,52,0.14)] backdrop-blur-md"
    >
      <div className="flex items-center justify-between border-b border-[#e8edf3] px-4 py-3">
        <div>
          <h2 className="text-[13px] font-semibold text-[#17191c]">Audit Log</h2>
          <p className="text-[11px] font-normal text-[#646d7a]">
            Riwayat perubahan data dan aksi undo
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAuditOpen(false)}
          aria-label="Tutup Audit Log"
          className="grid h-8 w-8 place-items-center rounded-lg text-[#596371] hover:bg-[#f4f6fa] hover:text-[#17191c]"
        >
          <CloseIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4">
        {logs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#dde3ec] bg-[#fafbfd] p-4 text-center text-[12px] text-[#646d7a]">
            Belum ada perubahan yang tercatat di audit log.
          </div>
        ) : (
          logs.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-[#e6ebf2] bg-[#fafbfd] p-3 text-[12px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#17191c]">{entry.aksi}</span>
                <span className="rounded-full border border-[#dce3ed] bg-white px-2 py-0.5 text-[11px] font-medium capitalize text-[#556171]">
                  {entry.actor}
                </span>
              </div>

              <div className="mt-1 text-[11px] text-[#646d7a]">
                Target: <span className="font-semibold text-[#17191c]">{entry.target}</span>
              </div>

              {entry.sebelum && (
                <div className="mt-2 rounded-lg bg-white p-2 text-[11px] text-[#556171]">
                  <div className="font-semibold text-[#646d7a]">Sebelum:</div>
                  <div className="font-mono break-all">
                    {JSON.stringify(entry.sebelum)}
                  </div>
                </div>
              )}

              {entry.sesudah && (
                <div className="mt-1.5 rounded-lg bg-white p-2 text-[11px] text-[#17191c]">
                  <div className="font-semibold text-[#646d7a]">Sesudah:</div>
                  <div className="font-mono break-all">
                    {JSON.stringify(entry.sesudah)}
                  </div>
                </div>
              )}

              <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[#646d7a]">
                <span>{entry.createdAt}</span>
                {entry.undoneAt ? (
                  <span className="font-semibold text-amber-800">
                    Sudah di-undo
                  </span>
                ) : entry.undoSnapshot ? (
                  <button
                    type="button"
                    onClick={() => void undoAudit(entry.id)}
                    className="rounded-lg border border-[#d6e0ee] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#2868d7] transition hover:bg-[#edf4ff]"
                  >
                    Undo
                  </button>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
