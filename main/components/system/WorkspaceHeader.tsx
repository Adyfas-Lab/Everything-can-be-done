"use client";

import Link from "next/link";
import { History, LogOut, Redo2, RotateCcw, Shield, Undo2 } from "lucide-react";
import { logoutAction } from "@/app/auth/actions";
import { useWorkspace } from "./WorkspaceContext";

export function WorkspaceHeader() {
  const {
    sidebarOpen,
    syncStatus,
    snapshot,
    auditOpen,
    setAuditOpen,
    seedDemo,
    canvasLoading,
    canUndoLayout,
    canRedoLayout,
    undoLayout,
    redoLayout,
    usageSummary,
    userRole,
    accountActive,
  } = useWorkspace();

  const frameCount = snapshot?.canvases.length ?? 0;
  const auditCount = snapshot?.auditLogs.length ?? 0;
  const canSeed = accountActive && (snapshot?.files.length ?? 0) === 0;

  const syncLabel =
    syncStatus === "tersinkron"
      ? "Tersimpan"
      : syncStatus === "memuat"
        ? "Memuat..."
        : syncStatus === "gagal"
          ? "Gagal sinkron"
          : "Mode demo";

  return (
    <header
      className={`fixed top-4 right-4 z-50 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface/95 px-3.5 py-2 shadow-[0_6px_20px_rgba(24,35,52,0.06)] transition-[left] duration-300 ease-out ${
        sidebarOpen ? "left-4 md:left-[376px]" : "left-36 md:left-40"
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5 text-sm">
        <strong className="truncate font-semibold text-ink">
          Kanvas Athena
        </strong>
        <span className="hidden text-xs text-ink-secondary sm:inline">
          {frameCount} frame
        </span>
        <span className="text-xs text-ink-secondary" aria-live="polite">
          {syncLabel}
        </span>
        {usageSummary && (
          <span className="hidden rounded-md border border-line bg-surface-warm px-2 py-0.5 text-xs font-medium text-ink-secondary tabular-nums lg:inline">
            Sisa {usageSummary.dailyTokensRemaining.toLocaleString("id-ID")} token
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={!canUndoLayout}
          onClick={() => void undoLayout()}
          aria-label="Batalkan urutan layout"
          title="Batalkan urutan layout"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-40"
        >
          <Undo2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        </button>

        <button
          type="button"
          disabled={!canRedoLayout}
          onClick={() => void redoLayout()}
          aria-label="Ulangi urutan layout"
          title="Ulangi urutan layout"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-40"
        >
          <Redo2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-pressed={auditOpen}
          onClick={() => setAuditOpen(!auditOpen)}
          className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
            auditOpen
              ? "border-accent/40 bg-accent-soft text-accent-hover"
              : "border-line bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink"
          }`}
        >
          <History className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          <span className="hidden sm:inline">Audit ({auditCount})</span>
        </button>

        {canSeed && (
          <button
            type="button"
            disabled={canvasLoading}
            onClick={() => void seedDemo()}
            className="hidden h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-45 sm:inline-flex"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>Data demo</span>
          </button>
        )}

        {userRole === "admin" && (
          <Link
            href="/admin"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <Shield className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span className="hidden sm:inline">Admin</span>
          </Link>
        )}

        <form action={logoutAction}>
          <button
            type="submit"
            aria-label="Keluar dari akun"
            title="Keluar"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-danger-soft hover:text-danger"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </form>
      </div>
    </header>
  );
}
