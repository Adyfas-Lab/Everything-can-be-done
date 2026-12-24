"use client";

import { useState, type ReactNode } from "react";

type ResponsiveLayoutProps = {
  sidebar: ReactNode;
  workspace: ReactNode;
  autoScroll?: boolean;
};

export function ResponsiveLayout({
  sidebar,
  workspace,
}: ResponsiveLayoutProps) {
  const [mobileTab, setMobileTab] = useState<"chat" | "canvas">("canvas");

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      {/* Mobile tab switcher */}
      <div className="flex border-b border-line bg-surface px-3 py-2 md:hidden">
        <div className="grid w-full grid-cols-2 gap-1 rounded-xl bg-surface-sunken p-1">
          <button
            type="button"
            onClick={() => setMobileTab("chat")}
            className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
              mobileTab === "chat"
                ? "bg-surface text-ink"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            Chat agen
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("canvas")}
            className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
              mobileTab === "canvas"
                ? "bg-surface text-ink"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            Kanvas analisis
          </button>
        </div>
      </div>

      {/* Tablet & Desktop side-by-side; Mobile controlled by active tab */}
      <aside
        className={`${
          mobileTab === "chat" ? "flex" : "hidden"
        } min-h-0 w-full flex-col border-r border-line bg-surface md:flex md:w-[300px] md:shrink-0 lg:w-[340px]`}
      >
        {sidebar}
      </aside>

      <section
        className={`${
          mobileTab === "canvas" ? "flex" : "hidden"
        } min-h-0 min-w-0 flex-1 flex-col md:flex`}
      >
        {workspace}
      </section>
    </div>
  );
}
