"use client";

import { TEMPLATE_CATALOG } from "@/lib/ai-ui/resolver";
import { useWorkspace } from "./WorkspaceContext";

export function CanvasTabs() {
  const { activeTemplateKey, switchTemplate, canvasLoading } = useWorkspace();

  return (
    <nav
      aria-label="Navigasi canvas analisis"
      className="athena-canvas-tabs athena-glass"
    >
      {TEMPLATE_CATALOG.map((item) => {
        const isActive = item.key === activeTemplateKey;
        return (
          <button
            key={item.key}
            type="button"
            disabled={canvasLoading}
            onClick={() => void switchTemplate(item.key)}
            className={isActive ? "active" : undefined}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
