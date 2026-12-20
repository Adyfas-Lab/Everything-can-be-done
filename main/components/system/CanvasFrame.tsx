"use client";

import { useState, type ReactNode } from "react";
import { ChevronDownIcon } from "@/components/Sidebar/sidebar-icons";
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
          ? "rounded-[18px] border border-[#e3e8f0] bg-white/75 p-4 shadow-[0_4px_20px_rgba(30,45,65,0.035)] backdrop-blur-xs md:p-5"
          : "col-span-1 rounded-[15px] border border-[#ebf0f6] bg-[#f8fafd]/85 p-3.5 md:col-span-8 lg:col-span-12"
      }
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2
            className={
              isSection
                ? "text-[14px] font-extrabold tracking-[-0.02em] text-[#1c232d]"
                : "text-[11px] font-bold tracking-[0.04em] text-[#687484] uppercase"
            }
          >
            {title}
          </h2>
          {description && (
            <p className="mt-0.5 text-[11px] text-[#7a8594]">{description}</p>
          )}
        </div>

        {collapsible && (
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? `Buka ${title}` : `Lipat ${title}`}
            className="inline-flex items-center gap-1 rounded-lg border border-[#e2e7ef] bg-white px-2 py-1 text-[10px] font-semibold text-[#5b6676] transition hover:bg-[#f5f7fa]"
          >
            <span>{collapsed ? "Tampilkan" : "Lipat"}</span>
            <ChevronDownIcon
              className={`h-3 w-3 transition-transform ${
                collapsed ? "-rotate-90" : "rotate-0"
              }`}
            />
          </button>
        )}
      </div>

      {!collapsed && (
        <>
          {loading ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
            </div>
          ) : error ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[11px] text-rose-700"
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
