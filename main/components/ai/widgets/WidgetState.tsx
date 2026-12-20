"use client";

import type { ReactNode } from "react";

type WidgetCardShellProps = {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyMessage?: string;
  children: ReactNode;
  className?: string;
};

export function WidgetCardShell({
  title,
  subtitle,
  badge,
  loading = false,
  error = null,
  empty = false,
  emptyMessage = "Belum ada data untuk ditampilkan.",
  children,
  className = "",
}: WidgetCardShellProps) {
  return (
    <div
      className={`flex h-full flex-col rounded-xl border border-line bg-surface p-5 ${className}`}
    >
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm leading-snug font-medium text-ink">
            {title}
          </h3>
          {subtitle && (
            <p className="mt-1 text-xs leading-relaxed font-normal text-ink-secondary">
              {subtitle}
            </p>
          )}
        </div>
        {badge && <div className="shrink-0">{badge}</div>}
      </header>

      {loading ? (
        <div className="space-y-3 py-1" aria-busy="true">
          <div className="h-6 w-2/5 rounded-md bg-surface-sunken" />
          <div className="h-3 w-4/5 rounded-md bg-surface-sunken" />
          <div className="h-16 w-full rounded-lg bg-surface-sunken" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-3 text-xs leading-relaxed text-danger"
        >
          <p className="font-medium">Gagal memuat widget</p>
          <p className="mt-1">{error}</p>
        </div>
      ) : empty ? (
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface-warm px-4 py-6 text-center text-xs leading-relaxed text-ink-secondary">
          {emptyMessage}
        </div>
      ) : (
        <div className="flex-1">{children}</div>
      )}
    </div>
  );
}

export function UnknownWidgetFallback({
  componentType,
  title,
}: {
  componentType: string;
  title?: string;
}) {
  return (
    <WidgetCardShell
      title={title || "Widget tidak dikenali"}
      subtitle="Tipe widget ini belum ada di katalog"
    >
      <div className="rounded-lg border border-dashed border-line-strong bg-surface-warm px-3.5 py-3 text-xs leading-relaxed text-ink-secondary">
        Widget dengan tipe{" "}
        <code className="font-mono text-ink">{componentType}</code> belum
        terdaftar, jadi belum bisa ditampilkan.
      </div>
    </WidgetCardShell>
  );
}
