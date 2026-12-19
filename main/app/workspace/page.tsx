"use client";

import { useState } from "react";
import "@/styles/workspace/workspace.css";
import { CanvasWorkspace } from "@/components/Canvas/CanvasWorkspace";
import { WorkspaceSidebar } from "@/components/Sidebar/WorkspaceSidebar";
import { DEMO_THREADS } from "@/components/Sidebar/sidebar-data";

export default function WorkspacePage() {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="workspace-shell">
      <WorkspaceSidebar
        initialThreads={DEMO_THREADS}
        isOpen={sidebarOpen}
        onToggleOpen={setSidebarOpen}
      />
      <div className="workspace-canvas-area">
        <CanvasWorkspace />
      </div>
    </div>
  );
}
