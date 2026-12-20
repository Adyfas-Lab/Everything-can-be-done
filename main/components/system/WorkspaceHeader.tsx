"use client";

import { History, RotateCcw } from "lucide-react";
import { TEMPLATE_CATALOG } from "@/lib/ai-ui/resolver";
import { CanvasTabs } from "./CanvasTabs";
import { useWorkspace } from "./WorkspaceContext";

export function WorkspaceHeader() {
  const {
    activeTemplateKey,
    syncStatus,
    snapshot,
    auditOpen,
    setAuditOpen,
    seedDemo,
    canvasLoading,
  } = useWorkspace();

  const currentTemplate =
    TEMPLATE_CATALOG.find((t) => t.key === activeTemplateKey) ??
    TEMPLATE_CATALOG[0];
  const auditCount = snapshot?.auditLogs.length ?? 0;

  const syncLabel =
    syncStatus === "tersinkron"
      ? "Tersimpan"
      : syncStatus === "memuat"
        ? "Menyimpan..."
        : syncStatus === "gagal"
          ? "Offline"
          : "Mode demo";

  return (
    <header className="athena-topbar">
      <div className="athena-topbar-left">
        <div className="athena-canvas-title">
          <strong>{currentTemplate.label}</strong>
          <span>·</span>
          <span>{syncLabel}</span>
        </div>

        <CanvasTabs />
      </div>

      <div className="athena-navright">
        <button
          type="button"
          aria-pressed={auditOpen}
          onClick={() => setAuditOpen(!auditOpen)}
          className={`athena-iconbtn ${auditOpen ? "active" : ""}`}
        >
          <History className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span>Audit ({auditCount})</span>
        </button>

        <button
          type="button"
          disabled={canvasLoading}
          onClick={() => void seedDemo()}
          className="athena-iconbtn hide-mobile"
        >
          <RotateCcw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span>Reset demo</span>
        </button>

        <div className="athena-avatar" title="Workspace Athena">
          A
        </div>
      </div>
    </header>
  );
}
