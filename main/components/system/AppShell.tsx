"use client";

import { useEffect, useState } from "react";
import {
  takePendingPrompt,
  type PendingPromptPayload,
} from "@/lib/workspace-sessions";
import { AuditPanel } from "./AuditPanel";
import { CanvasChatSidebar } from "./CanvasChatSidebar";
import { CanvasRenderer } from "./CanvasRenderer";
import { CanvasToolbar } from "./CanvasToolbar";
import { CanvasViewport } from "./CanvasViewport";
import { WorkspaceHeader } from "./WorkspaceHeader";
import { useWorkspace, WorkspaceProvider } from "./WorkspaceContext";

function WorkspaceShellInner() {
  const { sidebarOpen } = useWorkspace();

  return (
    <div
      className={`athena-workspace ${sidebarOpen ? "" : "sidebar-hidden"}`}
    >
      <CanvasViewport>
        <CanvasRenderer />
      </CanvasViewport>

      <CanvasChatSidebar />

      <WorkspaceHeader />
      <CanvasToolbar />
      <AuditPanel />
    </div>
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
