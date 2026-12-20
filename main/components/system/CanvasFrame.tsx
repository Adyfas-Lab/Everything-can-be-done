"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { CANVAS_GRID_CLASS } from "@/lib/ai-ui/layout";

type CanvasFrameProps = {
  title: string;
  description?: string;
  variant: "section" | "group";
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  loading?: boolean;
  error?: string | null;
  children: ReactNode;
};

export function CanvasFrame({
  title,
  description,
  variant,
  collapsible = true,
  defaultCollapsed = false,
  loading = false,
  error = null,
  children,
}: CanvasFrameProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  const isSection = variant === "section";

  return (
    <section
      className={
        isSection
          ? "rounded-2xl border border-line bg-surface p-4 md:p-5"
          : "col-span-1 rounded-xl border border-line bg-surface-warm p-3.5 md:col-span-8 lg:col-span-12"
      }
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            className={
              isSection
                ? "text-base leading-snug font-semibold tracking-tight text-ink"
                : "text-sm leading-snug font-medium text-ink"
            }
          >
            {title}
          </h2>
          {description && (
            <p className="mt-1 text-xs leading-relaxed font-normal text-ink-secondary">
              {description}
            </p>
          )}
        </div>

        {collapsible && (
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? `Buka ${title}` : `Lipat ${title}`}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <span>{collapsed ? "Tampilkan" : "Lipat"}</span>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${
                collapsed ? "-rotate-90" : "rotate-0"
              }`}
              strokeWidth={1.5}
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      {!collapsed && (
        <>
          {loading ? (
            <div
              className="grid grid-cols-1 gap-3 md:grid-cols-2"
              aria-busy="true"
            >
              <div className="h-28 rounded-xl bg-surface-sunken" />
              <div className="h-28 rounded-xl bg-surface-sunken" />
            </div>
          ) : error ? (
            <div
              role="alert"
              className="rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-xs leading-relaxed text-danger"
            >
              {error}
            </div>
          ) : (
            <div className={CANVAS_GRID_CLASS}>{children}</div>
          )}
        </>
      )}
    </section>
  );
}
