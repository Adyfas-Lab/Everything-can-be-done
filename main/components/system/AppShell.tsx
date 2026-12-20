"use client";

import { WorkspaceSidebar } from "@/components/Sidebar/sidebarMessageListt";
import type { SidebarThread } from "@/lib/type/sidebar-types";
import { AuditPanel } from "./AuditPanel";
import { CanvasRenderer } from "./CanvasRenderer";
import { CanvasToolbar } from "./CanvasToolbar";
import { CanvasViewport } from "./CanvasViewport";
import { WorkspaceHeader } from "./WorkspaceHeader";
import { useWorkspace, WorkspaceProvider } from "./WorkspaceContext";

const DEMO_THREADS: SidebarThread[] = [
  {
    id: "thread-demo-1",
    title: "Contoh percakapan",
    updatedAt: "10:42",
    dateLabel: "HARI INI · 10:42",
    messages: [
      {
        id: "msg-demo-1",
        role: "user",
        content: "Halo, apa kabar?",
        timestamp: "10:42",
      },
      {
        id: "msg-demo-2",
        role: "assistant",
        content: "Halo! Ini contoh balasan untuk preview komponen sidebar.",
        timestamp: "10:42",
      },
    ],
  },
  {
    id: "thread-demo-2",
    title: "Ide fitur baru",
    updatedAt: "Kemarin",
    dateLabel: "KEMARIN · 16:20",
    messages: [
      {
        id: "msg-demo-3",
        role: "user",
        content: "Catat ide fitur untuk minggu depan.",
        timestamp: "16:20",
      },
      {
        id: "msg-demo-4",
        role: "assistant",
        content: "Siap, ini contoh thread kedua di sidebar.",
        timestamp: "16:20",
      },
    ],
  },
];

function WorkspaceShellInner() {
  const { sidebarOpen, setSidebarOpen } = useWorkspace();

  return (
    <div
      className={`athena-workspace ${sidebarOpen ? "" : "sidebar-hidden"}`}
    >
      <CanvasViewport>
        <CanvasRenderer />
      </CanvasViewport>

      {/* Sidebar asli tetap dipertahankan tanpa mengubah file sidebar */}
      <WorkspaceSidebar
        initialThreads={DEMO_THREADS}
        isOpen={sidebarOpen}
        onToggleOpen={setSidebarOpen}
      />

      <WorkspaceHeader />
      <CanvasToolbar />
      <AuditPanel />
    </div>
  );
}

export function AppShell({ workspaceId = "default" }: { workspaceId?: string }) {
  return (
    <WorkspaceProvider workspaceId={workspaceId}>
      <WorkspaceShellInner />
    </WorkspaceProvider>
  );
}
