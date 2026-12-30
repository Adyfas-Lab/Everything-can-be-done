"use client";

import { useEffect, useState } from "react";
import {
  takePendingPrompt,
  type PendingPromptPayload,
} from "@/lib/workspace-sessions";
import { useMobileHeight } from "./useMobileHeight";
import { PagesContext, useWorkspacePages } from "./WorkspacePages";
import { AuditPanel } from "./AuditPanel";
import { CanvasChatSidebar } from "./CanvasChatSidebar";
import { CanvasRenderer } from "./CanvasRenderer";
import { CanvasToolbar } from "./CanvasToolbar";
import { CanvasViewport } from "./CanvasViewport";
import { WorkspaceHeader } from "./WorkspaceHeader";
import { useWorkspace, WorkspaceProvider } from "./WorkspaceContext";

function WorkspaceShellInner() {
  const { sidebarOpen } = useWorkspace();
  useMobileHeight();
  const view = useWorkspacePages();
  const hideChat = !!view.expanded || view.board;

  return (
    <PagesContext.Provider value={view}>
      <div
        data-mode={view.expanded ? "expanded" : view.board ? "board" : "chat"}
        className={`athena-workspace ${sidebarOpen ? "" : "sidebar-hidden"}`}
      >
        <CanvasViewport view={view}>
          <CanvasRenderer />
        </CanvasViewport>

        <div hidden={hideChat}>
          <CanvasChatSidebar />
        </div>
        <div className="athena-editor-controls" hidden={!!view.expanded}>
          <WorkspaceHeader />
          <CanvasToolbar />
          <AuditPanel />
        </div>
      </div>
    </PagesContext.Provider>
  );
}

type AppShellProps = {
  workspaceId?: string;
  threadId?: string;
  projectName?: string;
  userEmail?: string;
  userRole?: "user" | "admin";
  accountActive?: boolean;
};

export function AppShell({
  workspaceId = "default",
  threadId,
  projectName,
  userEmail = "",
  userRole = "user",
  accountActive = true,
}: AppShellProps) {
  const [pendingPrompt, setPendingPrompt] =
    useState<PendingPromptPayload | null>(null);

  useEffect(() => {
    if (!threadId) return;
    const timer = window.setTimeout(() => {
      const prompt = takePendingPrompt(threadId);
      if (prompt) setPendingPrompt(prompt);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [threadId]);

  return (
    <WorkspaceProvider
      key={threadId ?? "default"}
      workspaceId={workspaceId}
      threadId={threadId}
      projectName={projectName}
      initialPrompt={pendingPrompt?.prompt ?? null}
      initialAttachments={pendingPrompt?.attachments ?? null}
      userEmail={userEmail}
      userRole={userRole}
      accountActive={accountActive}
    >
      <WorkspaceShellInner />
    </WorkspaceProvider>
  );
}
