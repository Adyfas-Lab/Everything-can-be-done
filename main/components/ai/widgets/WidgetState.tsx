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
      className={`flex h-full flex-col rounded-[15px] bg-white p-[17px] ${className}`}
    >
      <header className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[13px] leading-[1.35] font-medium tracking-[-0.01em] text-[#17191c]">
            {title}
          </h3>
          {subtitle && (
            <p className="mt-0.5 text-[12px] leading-[1.45] font-normal text-[#646d7a]">
              {subtitle}
            </p>
          )}
        </div>
        {badge && <div className="shrink-0">{badge}</div>}
      </header>

      {loading ? (
        <div className="space-y-2.5 py-2" aria-busy="true">
          <div className="h-6 w-2/5 animate-pulse rounded-md bg-slate-100" />
          <div className="h-3.5 w-4/5 animate-pulse rounded-md bg-slate-100" />
          <div className="h-16 w-full animate-pulse rounded-lg bg-slate-50" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2.5 text-[12px] leading-[1.5] text-rose-700"
        >
          <p className="font-semibold">Gagal memuat widget</p>
          <p className="mt-0.5 text-rose-600">{error}</p>
        </div>
      ) : empty ? (
        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[#e2e7ef] bg-[#fafbfd] px-4 py-6 text-center text-[12px] leading-[1.5] text-[#646d7a]">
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
      title={title || "Komponen Tidak Dikenal"}
      subtitle={`Tipe "${componentType}" belum terdaftar pada widget registry.`}
      badge={
        <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
          Fallback
        </span>
      }
    >
      <div className="rounded-xl border border-dashed border-amber-200 bg-amber-50/40 px-3 py-2.5 text-[11px] text-amber-800">
        Komponen AI hanya dapat merender tipe yang terdaftar dalam{" "}
        <code className="font-mono text-[10px]">WIDGET_REGISTRY</code>.
      </div>
    </WidgetCardShell>
  );
}
