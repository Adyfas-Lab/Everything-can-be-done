"use client";

import { createContext, useContext, type ReactNode } from "react";
import {
  DEFAULT_COMPONENT_APPEARANCE,
  resolveAppearanceStyles,
  type ComponentAppearance,
} from "@/lib/ai-ui/appearance";

const WidgetAppearanceContext = createContext<ComponentAppearance | undefined>(
  undefined,
);

export function WidgetAppearanceProvider({
  appearance,
  children,
}: {
  appearance?: ComponentAppearance;
  children: ReactNode;
}) {
  return (
    <WidgetAppearanceContext.Provider value={appearance}>
      {children}
    </WidgetAppearanceContext.Provider>
  );
}

export function useWidgetAppearance(): ComponentAppearance {
  return useContext(WidgetAppearanceContext) ?? DEFAULT_COMPONENT_APPEARANCE;
}

type WidgetCardShellProps = {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  appearance?: ComponentAppearance;
  selected?: boolean;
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
  appearance,
  selected = false,
  loading = false,
  error = null,
  empty = false,
  emptyMessage = "Belum ada data untuk ditampilkan.",
  children,
  className = "",
}: WidgetCardShellProps) {
  const ctxAppearance = useWidgetAppearance();
  const effectiveAppearance = appearance ?? ctxAppearance;
  const resolved = resolveAppearanceStyles(effectiveAppearance);

  // Outer wrapper keeps focus/selection rings independent from AI-controlled colors.
  return (
    <div
      className={`h-full rounded-xl focus-within:ring-2 focus-within:ring-accent/40 ${
        selected ? "ring-2 ring-accent ring-offset-2 ring-offset-paper" : ""
      } ${className}`}
      data-appearance-bg={effectiveAppearance.background}
    >
      <div
        className="flex h-full flex-col rounded-xl p-5 transition-colors"
        style={resolved.style}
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
