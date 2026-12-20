"use client";

import { ActivityIcon } from "@/components/Sidebar/sidebar-icons";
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
      ? "Auto-saved"
      : syncStatus === "memuat"
        ? "Syncing..."
        : syncStatus === "gagal"
          ? "Offline"
          : "Auto-saved";

  return (
    <header className="athena-topbar">
      <div className="athena-topbar-left">
        <div className="athena-canvas-title athena-glass">
          <strong>{currentTemplate.label}</strong>
          <span>·</span>
          <span>{syncLabel}</span>
        </div>

        <CanvasTabs />
      </div>

      <div className="athena-navright athena-glass">
        <button
          type="button"
          onClick={() => setAuditOpen(!auditOpen)}
          className={`athena-iconbtn ${auditOpen ? "active" : ""}`}
        >
          <ActivityIcon className="h-3.5 w-3.5" />
          <span>Audit ({auditCount})</span>
        </button>

        <button
          type="button"
          disabled={canvasLoading}
          onClick={() => void seedDemo()}
          className="athena-iconbtn hide-mobile"
        >
          Reset Demo
        </button>

        <div className="athena-avatar" title="Workspace Athena">
          A
        </div>
      </div>
    </header>
  );
}
