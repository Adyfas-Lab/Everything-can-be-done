"use client";

import { useState } from "react";
import { ChevronDownIcon, TrashIcon } from "@/components/Sidebar/sidebar-icons";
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
        className="mb-2 flex w-full items-center justify-between text-left"
      >
        <span className="text-[9px] font-extrabold tracking-[0.1em] text-[#929aa5] uppercase">
          SESI ANALISIS ({threads.length})
        </span>
        <ChevronDownIcon
          className={`h-3 w-3 text-[#929aa5] transition-transform ${
            open ? "rotate-0" : "-rotate-90"
          }`}
        />
      </button>

      {open && (
        <div className="space-y-1">
          {threads.map((thread) => {
            const isActive = thread.id === activeThreadId;
            return (
              <div
                key={thread.id}
                className={`group flex items-center justify-between rounded-[9px] px-2.5 py-1.5 text-[11px] transition ${
                  isActive
                    ? "bg-[#edf4ff] font-bold text-[#315f9d]"
                    : "text-[#69727d] hover:bg-[#f5f7fa]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectThread(thread.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate">{thread.title}</div>
                  <div className="text-[9px] font-normal text-[#9aa3b0]">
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
  );
}
