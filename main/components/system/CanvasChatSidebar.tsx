"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Menu } from "lucide-react";
import { SidebarComposer } from "@/components/Sidebar/SidebarComposer";
import { SidebarHeader } from "@/components/Sidebar/SidebarHeader";
import { SidebarMessageList } from "@/components/Sidebar/SidebarMessageList";
import { useWorkspace } from "./WorkspaceContext";

export function CanvasChatSidebar() {
  const router = useRouter();
  const {
    sidebarOpen,
    setSidebarOpen,
    threads,
    activeThread,
    agentStatus,
    selectThread,
    deleteThread,
    sendMessage,
  } = useWorkspace();
  const [prompt, setPrompt] = useState("");
  const isRunning = agentStatus === "berjalan";

  function handleSend() {
    const clean = prompt.trim();
    if (!clean || isRunning) return;
    setPrompt("");
    void sendMessage(clean);
  }

  return (
    <>
      {!sidebarOpen && (
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Buka sidebar"
          className="fixed top-4 left-4 z-[60] flex items-center gap-2 rounded-[12px] border border-[#e5e8ed] bg-white/85 px-3.5 py-2.5 text-[11px] font-semibold text-[#17191c] shadow-[0_12px_36px_rgba(24,35,52,0.10)] backdrop-blur-[18px] transition hover:bg-white"
        >
          <Menu className="h-3.5 w-3.5 text-[#4d5865]" />
          <span>Open sidebar</span>
        </button>
      )}

      <aside
        aria-label="Sidebar percakapan"
        className={`fixed top-4 bottom-4 left-4 z-[60] flex w-[min(88vw,344px)] flex-col overflow-hidden rounded-[20px] border border-white/85 bg-white/85 shadow-[0_12px_36px_rgba(24,35,52,0.10)] backdrop-blur-[18px] transition-all duration-300 ease-out md:w-[344px] ${
          sidebarOpen
            ? "translate-x-0 opacity-100"
            : "pointer-events-none -translate-x-[calc(100%+24px)] opacity-0"
        }`}
      >
        <SidebarHeader
          onNewChat={() => router.push("/workspace")}
          onCollapse={() => setSidebarOpen(false)}
        />

        <SidebarMessageList
          threads={threads}
          activeThread={activeThread}
          onSelectThread={selectThread}
          onDeleteThread={deleteThread}
        />

        <SidebarComposer
          prompt={prompt}
          onPromptChange={setPrompt}
          onSend={handleSend}
        />
      </aside>
    </>
  );
}
