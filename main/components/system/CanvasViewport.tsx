"use client";

import type { ReactNode } from "react";
import { useWorkspace } from "./WorkspaceContext";

export function CanvasViewport({ children }: { children: ReactNode }) {
  const { sidebarOpen } = useWorkspace();

  return (
    <main
      aria-label="Kanvas analisis"
      className={`h-screen w-full overflow-y-auto overflow-x-hidden pt-[72px] pb-24 transition-[padding] duration-200 ease-out ${
        sidebarOpen ? "px-4 md:pr-6 md:pl-[328px]" : "px-4 md:px-8"
      }`}
      style={{
        backgroundColor: "#FAFAFA",
        backgroundImage: "radial-gradient(#CBD5E1 1px, transparent 1px)",
        backgroundSize: "20px 20px",
      }}
    >
      <div className="mx-auto max-w-6xl">{children}</div>
    </main>
  );
}