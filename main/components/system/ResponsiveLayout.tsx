"use client";

import { useState, type ReactNode } from "react";

type ResponsiveLayoutProps = {
  sidebar: ReactNode;
  workspace: ReactNode;
};

export function ResponsiveLayout({
  sidebar,
  workspace,
}: ResponsiveLayoutProps) {
  const [mobileTab, setMobileTab] = useState<"chat" | "canvas">("canvas");

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      {/* Mobile tab switcher */}
      <div className="flex border-b border-[#e6ebf1] bg-white px-3 py-2 md:hidden">
        <div className="grid w-full grid-cols-2 gap-1 rounded-xl bg-[#f3f5f9] p-1">
          <button
            type="button"
            onClick={() => setMobileTab("chat")}
            className={`rounded-lg py-1.5 text-[11px] font-bold transition ${
              mobileTab === "chat"
                ? "bg-white text-[#1f2630] shadow-xs"
                : "text-[#6d7887]"
            }`}
          >
            Chat Agen
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("canvas")}
            className={`rounded-lg py-1.5 text-[11px] font-bold transition ${
              mobileTab === "canvas"
                ? "bg-white text-[#1f2630] shadow-xs"
                : "text-[#6d7887]"
            }`}
          >
            Canvas Analisis
          </button>
        </div>
      </div>

      {/* Tablet & Desktop side-by-side; Mobile controlled by active tab */}
      <aside
        className={`${
          mobileTab === "chat" ? "flex" : "hidden"
        } min-h-0 w-full flex-col border-r border-[#e6ebf1] bg-[#f6f8fb] md:flex md:w-[310px] md:shrink-0 lg:w-[368px]`}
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
