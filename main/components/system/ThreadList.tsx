"use client";

import { useState } from "react";
import { ChevronDown, Trash2 } from "lucide-react";
import type { SidebarThread } from "@/lib/type/sidebar-types";

type ThreadListProps = {
  threads: SidebarThread[];
  activeThreadId: string;
  onSelectThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
};

export function ThreadList({
  threads,
  activeThreadId,
  onSelectThread,
  onDeleteThread,
}: ThreadListProps) {
  const [open, setOpen] = useState(true);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="mb-2 flex w-full items-center justify-between text-left"
      >
        <span className="text-xs font-medium text-ink-secondary">
          Sesi analisis ({threads.length})
        </span>
        <ChevronDown
          className={`h-4 w-4 text-ink-muted transition-transform ${
            open ? "rotate-0" : "-rotate-90"
          }`}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="space-y-1">
          {threads.map((thread) => {
            const isActive = thread.id === activeThreadId;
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
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate">{thread.title}</div>
                  <div className="mt-0.5 text-xs font-normal text-ink-muted">
                    {thread.updatedAt}
                  </div>
                </button>
                {threads.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteThread(thread.id);
                    }}
                    aria-label={`Hapus percakapan ${thread.title}`}
                    className="rounded-md p-1 text-ink-muted opacity-0 transition group-hover:opacity-100 focus-within:opacity-100 focus-visible:opacity-100 hover:bg-surface hover:text-danger"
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
  );
}
