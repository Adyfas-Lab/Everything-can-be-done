"use client";

import { useEffect, useRef, useState } from "react";
import { APP_NAME } from "@/lib/brand";
import type { SidebarThread } from "@/lib/type/sidebar-types";
import { ChevronDown, Trash2 } from "lucide-react";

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
      className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-2 [scrollbar-color:rgba(138,132,122,0.35)_transparent] [scrollbar-width:thin]"
      aria-label="Riwayat percakapan dan chat"
    >
      <div>
        <button
          type="button"
          onClick={() => setRecentOpen((prev) => !prev)}
          aria-expanded={recentOpen}
          className="mb-2 flex w-full items-center justify-between text-left"
        >
          <span className="text-xs font-medium text-ink-secondary">
            Percakapan terbaru ({threads.length})
          </span>
          <ChevronDown
            className={`h-4 w-4 text-ink-muted transition-transform ${
              recentOpen ? "rotate-0" : "-rotate-90"
            }`}
            strokeWidth={1.5}
            aria-hidden="true"
          />
        </button>

        {recentOpen && (
          <div className="space-y-1">
            {threads.map((thread) => {
              const isActive = thread.id === activeThread.id;
              return (
                <div
                  key={thread.id}
                  className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 text-[13px] transition-colors ${
                    isActive
                      ? "bg-accent-soft font-medium text-accent-hover"
                      : "text-ink-secondary hover:bg-surface-hover hover:text-ink"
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
                      className="rounded-md p-1 text-ink-muted opacity-0 transition group-hover:opacity-100 hover:bg-surface hover:text-danger focus-visible:opacity-100"
                    >
                      <Trash2
                        className="h-4 w-4"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="my-5 text-center text-xs font-normal text-ink-muted">
        {activeThread.dateLabel}
      </div>

      <div className="space-y-3.5">
        {activeThread.messages.map((msg) => {
          if (msg.role === "user") {
            return (
              <div
                key={msg.id}
                className="rounded-xl bg-surface-sunken px-3.5 py-3 text-[13px] leading-relaxed text-ink"
              >
                {msg.content}
              </div>
            );
          }

          return (
            <div
              key={msg.id}
              className={`text-[13px] leading-relaxed ${
                msg.isError ? "text-danger" : "text-ink-secondary"
              }`}
            >
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-ink">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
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
