"use client";

import { useEffect, useRef, useState } from "react";
import { APP_NAME } from "@/lib/brand";
import type { SidebarThread } from "@/lib/type/sidebar-types";
import { ChevronDown, Sparkles, Trash2 } from "lucide-react";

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
  const [recentOpen, setRecentOpen] = useState(false);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [activeThread.id, activeThread.messages.length]);

  const hasMessages = activeThread.messages.length > 0;

  return (
    <section
      className="min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-2 [scrollbar-color:rgba(148,163,184,0.35)_transparent] [scrollbar-width:thin]"
      aria-label="Riwayat percakapan dan chat"
    >
      {threads.length > 1 && (
        <div className="mb-3 border-b border-[#E5E7EB] pb-2">
          <button
            type="button"
            onClick={() => setRecentOpen((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-[6px] px-1.5 py-1 text-left transition-colors hover:bg-[#F3F4F6]"
          >
            <span className="text-[11px] font-medium tracking-wider text-[#6B7280] uppercase">
              Recent chats ({threads.length})
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-[#6B7280] transition-transform ${
                recentOpen ? "rotate-0" : "-rotate-90"
              }`}
            />
          </button>

          {recentOpen && (
            <div className="mt-1 space-y-0.5">
              {threads.map((thread) => {
                const isActive = thread.id === activeThread.id;
                return (
                  <div
                    key={thread.id}
                    className={`group flex items-center justify-between rounded-[6px] px-2 py-1.5 text-[12px] transition-colors ${
                      isActive
                        ? "bg-[#EFF6FF] font-semibold text-[#0052CC]"
                        : "text-[#374151] hover:bg-[#F3F4F6] hover:text-[#111827]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectThread(thread.id)}
                      className="min-w-0 flex-1 truncate text-left"
                    >
                      {thread.title}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteThread(thread.id);
                      }}
                      aria-label={`Hapus percakapan ${thread.title}`}
                      className="ml-1.5 rounded p-0.5 text-[#9CA3AF] opacity-0 transition group-hover:opacity-100 hover:bg-white hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {hasMessages && activeThread.dateLabel && (
        <div className="my-3 text-center text-[11px] font-medium tracking-wider text-[#9CA3AF] uppercase">
          {activeThread.dateLabel}
        </div>
      )}

      <div className="space-y-3">
        {activeThread.messages.map((msg) => {
          if (msg.role === "user") {
            return (
              <div
                key={msg.id}
                className="rounded-[8px] border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2.5 text-[13px] leading-[18px] text-[#374151]"
              >
                <p className="whitespace-pre-line">{msg.content}</p>
              </div>
            );
          }

          return (
            <div
              key={msg.id}
              className={`px-1 text-[13px] leading-[19px] ${
                msg.isError ? "text-rose-600" : "text-[#374151]"
              }`}
            >
              <div className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold text-[#0066FF]">
                <Sparkles className="h-3 w-3" />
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