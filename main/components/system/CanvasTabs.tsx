"use client";

import { TEMPLATE_CATALOG } from "@/lib/ai-ui/resolver";
import { useWorkspace } from "./WorkspaceContext";

export function CanvasTabs() {
  const { activeTemplateKey, switchTemplate, canvasLoading } = useWorkspace();

  return (
    <nav aria-label="Navigasi kanvas analisis" className="athena-canvas-tabs">
      {TEMPLATE_CATALOG.map((item) => {
        const isActive = item.key === activeTemplateKey;
        return (
          <button
            key={item.key}
            type="button"
            aria-current={isActive ? "page" : undefined}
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
