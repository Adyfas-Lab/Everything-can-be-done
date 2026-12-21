"use client";

import type { ReactNode } from "react";
import { useWorkspace } from "./WorkspaceContext";

export function CanvasViewport({ children }: { children: ReactNode }) {
  const { sidebarOpen } = useWorkspace();

  return (
    <main
      aria-label="Kanvas analisis"
      className={`h-screen w-full overflow-y-auto overflow-x-hidden bg-paper pt-20 pb-24 transition-[padding] duration-300 ease-out ${
        sidebarOpen ? "px-4 md:pr-6 md:pl-[376px]" : "px-4 md:px-8"
      }`}
    >
      <div className="mx-auto max-w-6xl">{children}</div>
    </main>
  );
}
