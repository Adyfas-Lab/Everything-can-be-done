"use client";

import { useRef, useState } from "react";
import type {
  SidebarThread,
  WorkspaceSidebarProps,
} from "@/lib/type/sidebar-types";
import { Menu } from "lucide-react";
import { DEFAULT_THREADS, formatTimeNow } from "./sidebar-data";
import { SidebarComposer } from "./SidebarComposer";
import { SidebarHeader } from "./SidebarHeader";
import { SidebarMessageList } from "./SidebarMessageList";

export function WorkspaceSidebar({
  initialThreads,
  initialOpen = true,
  isOpen: controlledOpen,
  onToggleOpen,
  className = "",
}: WorkspaceSidebarProps) {
  const startingThreads =
    initialThreads && initialThreads.length > 0
      ? initialThreads
      : DEFAULT_THREADS;
  const [threads, setThreads] = useState<SidebarThread[]>(startingThreads);
  const [activeThreadId, setActiveThreadId] = useState<string>(
    startingThreads[0].id,
  );
  const [internalOpen, setInternalOpen] = useState(initialOpen);
  const idCounterRef = useRef(1);

  const open = controlledOpen ?? internalOpen;
  const activeThread =
    threads.find((thread) => thread.id === activeThreadId) ?? threads[0];

  function nextId(prefix: string) {
    const id = `${prefix}-${idCounterRef.current}`;
    idCounterRef.current += 1;
    return id;
  }

  function handleSetOpen(nextOpen: boolean) {
    if (controlledOpen === undefined) {
      setInternalOpen(nextOpen);
    }
    onToggleOpen?.(nextOpen);
  }

  function handleNewChat() {
    const timeLabel = formatTimeNow();
    const newThread: SidebarThread = {
      id: nextId("local-thread"),
      title: `New chat ${threads.length + 1}`,
      updatedAt: timeLabel,
      dateLabel: `HARI INI · ${timeLabel.toUpperCase()}`,
      messages: [
        {
          id: nextId("local-msg"),
          role: "assistant",
          content: "Halo! Tulis pesan di bawah untuk memulai percakapan.",
          timestamp: timeLabel,
        },
      ],
    };
    setThreads((prev) => [newThread, ...prev]);
    setActiveThreadId(newThread.id);
  }

  function handleDeleteThread(threadId: string) {
    if (threads.length <= 1) return;
    const remaining = threads.filter((thread) => thread.id !== threadId);
    setThreads(remaining);
    if (activeThreadId === threadId) {
      setActiveThreadId(remaining[0].id);
    }
  }

  function sendPromptText(
    prompt: string,
    files: Array<{ file: File; jenis: "penjualan" | "income" | "generic" }>,
  ) {
    const clean = prompt.trim();
    if (!clean) return;
    const attachments = files.map((item) => ({
      name: item.file.name,
      jenis: item.jenis,
      sizeBytes: item.file.size,
    }));

    const timestamp = formatTimeNow();
    const messageId = nextId("local-msg");
    setThreads((prev) =>
      prev.map((thread) => {
        if (thread.id !== activeThread.id) return thread;
        const shouldRetitle =
          thread.title.startsWith("New chat") || thread.messages.length === 0;
        return {
          ...thread,
          title: shouldRetitle
            ? `${clean.slice(0, 34)}${clean.length > 34 ? "…" : ""}`
            : thread.title,
          updatedAt: timestamp,
          messages: [
            ...thread.messages,
            {
              id: messageId,
              role: "user" as const,
              content: clean,
              timestamp,
              ...(attachments.length > 0 ? { attachments } : {}),
            },
          ],
        };
      }),
    );
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => handleSetOpen(true)}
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
          open
            ? "translate-x-0 opacity-100"
            : "pointer-events-none -translate-x-[calc(100%+24px)] opacity-0"
        } ${className}`}
      >
        <SidebarHeader
          onNewChat={handleNewChat}
          onCollapse={() => handleSetOpen(false)}
        />

        <SidebarMessageList
          threads={threads}
          activeThread={activeThread}
          onSelectThread={setActiveThreadId}
          onDeleteThread={handleDeleteThread}
        />

        <SidebarComposer onSend={sendPromptText} />
      </aside>
    </>
  );
}
