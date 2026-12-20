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
  const [prompt, setPrompt] = useState("");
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
      title: `Percakapan baru ${threads.length + 1}`,
      updatedAt: timeLabel,
      dateLabel: `Hari ini · ${timeLabel}`,
      messages: [
        {
          id: nextId("local-msg"),
          role: "assistant",
          content: "Halo, tulis pesan di bawah untuk memulai percakapan.",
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

  function sendPromptText() {
    const clean = prompt.trim();
    if (!clean) return;

    const timestamp = formatTimeNow();
    const messageId = nextId("local-msg");
    setThreads((prev) =>
      prev.map((thread) => {
        if (thread.id !== activeThread.id) return thread;
        const shouldRetitle =
          thread.title.startsWith("Percakapan baru") ||
          thread.title.startsWith("New chat") ||
          thread.title.startsWith("Sesi baru") ||
          thread.messages.length === 0;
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
            },
          ],
        };
      }),
    );
    setPrompt("");
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => handleSetOpen(true)}
          aria-label="Buka sidebar"
          className="fixed top-4 left-4 z-[60] inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-hover"
        >
          <Menu className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span>Buka sidebar</span>
        </button>
      )}

      <aside
        aria-label="Sidebar percakapan"
        className={`fixed inset-y-0 left-0 z-[60] flex w-[min(88vw,280px)] flex-col overflow-hidden border-r border-line bg-surface transition-transform duration-300 ease-out ${
          open
            ? "translate-x-0"
            : "pointer-events-none -translate-x-full"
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

        <SidebarComposer
          prompt={prompt}
          onPromptChange={setPrompt}
          onSend={sendPromptText}
        />
      </aside>
    </>
  );
}
