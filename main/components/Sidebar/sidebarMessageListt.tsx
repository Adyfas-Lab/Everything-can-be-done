"use client";

import { useEffect, useRef, useState } from "react";
import { APP_NAME } from "@/lib/brand";
import {
  ChevronDownIcon,
  MenuIcon,
  PlusIcon,
  SendArrowIcon,
  SidebarCollapseIcon,
  SparkleIcon,
  TrashIcon,
} from "./sidebar-icons";
import type {
  SidebarThread,
  WorkspaceSidebarProps,
} from "../../lib/type/sidebar-types";

type SidebarMessageListProps = {
  threads: SidebarThread[];
  activeThread: SidebarThread;
  onSelectThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
};


export function SidebarMessageList({
  threads,
  activeThread,
  onSelectThread,
  onDeleteThread,
}: SidebarMessageListProps) {
  const [recentOpen, setRecentOpen] = useState(true);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [activeThread.id, activeThread.messages.length]);

  return (
    <section
      className="min-h-0 flex-1 overflow-y-auto px-4 pt-3.5 pb-2 [scrollbar-color:rgba(148,163,184,0.35)_transparent] [scrollbar-width:thin]"
      aria-label="Riwayat percakapan dan chat"
    >
      <div>
        <button
          type="button"
          onClick={() => setRecentOpen((prev) => !prev)}
          className="mb-2 flex w-full items-center justify-between text-left"
        >
          <span className="text-[9px] font-extrabold tracking-[0.1em] text-[#929aa5] uppercase">
            RECENT CONVERSATIONS ({threads.length})
          </span>
          <ChevronDownIcon
            className={`h-3 w-3 text-[#929aa5] transition-transform ${recentOpen ? "rotate-0" : "-rotate-90"
              }`}
          />
        </button>

        {recentOpen && (
          <div className="space-y-1">
            {threads.map((thread) => {
              const isActive = thread.id === activeThread.id;
              return (
                <div
                  key={thread.id}
                  className={`group flex items-center justify-between rounded-[9px] px-2.5 py-2 text-[11px] transition ${isActive
                      ? "bg-[#edf4ff] font-bold text-[#315f9d]"
                      : "text-[#69727d] hover:bg-[#f5f7fa]"
                    }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectThread(thread.id)}
                    className="min-w-0 flex-1 truncate text-left"
                  >
                    {thread.title}
                  </button>
                  {threads.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteThread(thread.id);
                      }}
                      aria-label={`Hapus percakapan ${thread.title}`}
                      className="ml-1.5 rounded p-0.5 text-[#9aa2ad] opacity-0 transition group-hover:opacity-100 hover:bg-white hover:text-rose-600"
                    >
                      <TrashIcon className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="my-5 text-center text-[9px] font-bold tracking-[0.08em] text-[#9aa2ad] uppercase">
        {activeThread.dateLabel}
      </div>

      <div className="space-y-3">
        {activeThread.messages.map((msg) => {
          if (msg.role === "user") {
            return (
              <div
                key={msg.id}
                className="rounded-[12px] bg-[#f5f7fa] px-3.5 py-3 text-[11px] leading-[1.65] text-[#5b6571]"
              >
                {msg.content}
              </div>
            );
          }

          return (
            <div
              key={msg.id}
              className={`text-[11px] leading-[1.7] ${msg.isError ? "text-rose-600" : "text-[#606b77]"
                }`}
            >
              <div className="mb-1.5 flex items-center gap-1.5 font-extrabold text-[#4285f4]">
                <SparkleIcon className="h-3 w-3" />
                <span>{APP_NAME}</span>
              </div>
              <p className="whitespace-pre-line">{msg.content}</p>
            </div>
          );
        })}
        <div ref={bottomAnchorRef} />
      </div>
    </section>
  );
}

const DEFAULT_THREADS: SidebarThread[] = [
  {
    id: "thread-default",
    title: "New chat",
    updatedAt: "09:00",
    dateLabel: "HARI INI · 09:00",
    messages: [
      {
        id: "msg-default",
        role: "assistant",
        content: "Halo! Tulis pesan di bawah untuk memulai percakapan.",
        timestamp: "09:00",
      },
    ],
  },
];

function formatTimeNow(): string {
  return new Date().toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Floating glassmorphism chat sidebar for the Workspace UI prototype.
 * Pure UI: local thread/prompt state only, no API or agent wiring.
 */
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

  function sendPromptText() {
    const clean = prompt.trim();
    if (!clean) return;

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
            },
          ],
        };
      }),
    );
    setPrompt("");
  }


  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const resizeTextarea = () => {
    const el = textareaRef.current;
    if (!el) return;

    el.style.height = "auto";
    const maxHeight = 160; 
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  };

  useEffect(() => {
    resizeTextarea();
  }, [prompt]);

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => handleSetOpen(true)}
          aria-label="Buka sidebar"
          className="fixed top-4 left-4 z-[60] flex items-center gap-2 rounded-[12px] border border-[#e5e8ed] bg-white/85 px-3.5 py-2.5 text-[11px] font-semibold text-[#17191c] shadow-[0_12px_36px_rgba(24,35,52,0.10)] backdrop-blur-[18px] transition hover:bg-white"
        >
          <MenuIcon className="h-3.5 w-3.5 text-[#4d5865]" />
          <span>Open sidebar</span>
        </button>
      )}

      <aside
        aria-label="Sidebar percakapan"
        className={`fixed top-4 bottom-4 left-4 z-[60] flex w-[min(88vw,344px)] flex-col overflow-hidden rounded-[20px] border border-white/85 bg-white/85 shadow-[0_12px_36px_rgba(24,35,52,0.10)] backdrop-blur-[18px] transition-all duration-300 ease-out md:w-[344px] ${open
            ? "translate-x-0 opacity-100"
            : "pointer-events-none -translate-x-[calc(100%+24px)] opacity-0"
          } ${className}`}
      >
        <div className="flex-none border-b border-[#e5e8ed]/80 px-[18px] pt-[18px] pb-[13px]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="grid h-6 w-6 place-items-center rounded-[8px] bg-[#17191c] text-white">
                <SparkleIcon className="h-3.5 w-3.5" />
              </div>
              <h1 className="m-0 text-[14px] font-bold tracking-[-0.02em] text-[#17191c]">
                {APP_NAME}
              </h1>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleNewChat}
                className="flex items-center gap-1 rounded-[10px] border border-[#e5e8ed] bg-white px-2.5 py-1.5 text-[10px] font-semibold text-[#4d5865] transition hover:bg-[#f5f7fa]"
              >
                <PlusIcon className="h-3 w-3" />
                <span>New chat</span>
              </button>

              <button
                type="button"
                onClick={() => handleSetOpen(false)}
                aria-label="Tutup sidebar"
                title="Collapse sidebar"
                className="grid h-7 w-7 place-items-center rounded-[9px] border border-transparent text-[#68717d] transition hover:border-[#e5e8ed] hover:bg-white hover:text-[#17191c]"
              >
                <SidebarCollapseIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <SidebarMessageList
          threads={threads}
          activeThread={activeThread}
          onSelectThread={setActiveThreadId}
          onDeleteThread={handleDeleteThread}
        />

        <div className="flex-none bg-white/70 p-3">
          <div className="rounded-[13px] border border-[#e1e6ed] bg-white p-3 shadow-[0_3px_10px_rgba(20,30,45,0.04)]">
            <textarea
              ref={textareaRef}
              id="sidebar-prompt"
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value);
                resizeTextarea();
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendPromptText();
                }
              }}
              placeholder="Tulis pesan..."
              rows={1}
              className="max-h-[160px] min-h-[36px] w-full resize-none overflow-y-hidden bg-transparent text-[11px] leading-relaxed text-[#17191c] placeholder-[#8c95a0] outline-none border-0"
            />

            <div className="mt-1.5 flex items-center justify-end">
              <button
                type="button"
                disabled={!prompt.trim()}
                onClick={sendPromptText}
                aria-label="Kirim pesan"
                className="grid h-[31px] w-[31px] place-items-center rounded-[9px] bg-[#4285f4] text-white transition hover:bg-[#2868d7] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <SendArrowIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
