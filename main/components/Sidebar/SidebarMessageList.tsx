"use client";
import { PlanPanel } from "@/components/system/PlanPanel";

import { useEffect, useRef, useState } from "react";
import { APP_NAME } from "@/lib/brand";
import type { SidebarThread } from "@/lib/type/sidebar-types";
import { ChevronDown, FileSpreadsheet, Sparkles, Trash2 } from "lucide-react";
import { AgentStatusIndicator } from "@/components/system/AgentStatusIndicator";

type SidebarMessageListProps = {
  children?: React.ReactNode;
  interactionKey?: string;
  threads: SidebarThread[];
  activeThread: SidebarThread;
  onSelectThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  autoScroll?: boolean;
  agentRunning?: boolean;
  phaseState?: "thinking" | "working" | "done";
  phaseLabel?: string | null;
  phaseElapsedMs?: number;
};

export function SidebarMessageList({
  threads,
  activeThread,
  onSelectThread,
  onDeleteThread,
  children,
  interactionKey,
  autoScroll = true,
  agentRunning = false,
  phaseState = "thinking",
  phaseLabel = null,
  phaseElapsedMs,
}: SidebarMessageListProps) {
  const [recentOpen, setRecentOpen] = useState(true);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!autoScroll) return;
    bottomAnchorRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [
    autoScroll,
    activeThread.id,
    activeThread.messages.length,
    interactionKey,
    agentRunning,
    phaseLabel,
  ]);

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
          <ChevronDown
            className={`h-3 w-3 text-[#929aa5] transition-transform ${
              recentOpen ? "rotate-0" : "-rotate-90"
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
                  className={`group flex items-center justify-between rounded-[9px] px-2.5 py-2 text-[11px] transition ${
                    isActive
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
                      <Trash2 className="h-3 w-3" />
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
          if (msg.plan) return <PlanPanel key={msg.id} steps={msg.plan} />;
          if (msg.role === "user") {
            return (
              <div
                key={msg.id}
                className="rounded-[12px] bg-[#f5f7fa] px-3.5 py-3 text-[11px] leading-[1.65] text-[#5b6571]"
              >
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="mb-2 space-y-1.5">
                    {msg.attachments.map((att, index) => (
                      <div
                        key={`${msg.id}-att-${index}`}
                        className="flex items-center gap-2 rounded-[9px] border border-[#e1e6ed] bg-white px-2.5 py-1.5"
                      >
                        <FileSpreadsheet
                          className="h-3.5 w-3.5 shrink-0 text-[#2868d7]"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11px] font-medium text-[#17191c]">
                            {att.name}
                          </div>
                          <div className="text-[10px] text-[#8c95a0]">
                            {att.jenis === "income" ? "Income" : "Penjualan"}
                            {typeof att.rowCount === "number"
                              ? ` · ${att.rowCount} baris`
                              : ""}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <p className="whitespace-pre-line">{msg.content}</p>
              </div>
            );
          }

          return (
            <div
              key={msg.id}
              className={`text-[11px] leading-[1.7] ${
                msg.isError ? "text-rose-600" : "text-[#606b77]"
              }`}
            >
              <div className="mb-1.5 flex items-center gap-1.5 font-extrabold text-[#4285f4]">
                <Sparkles className="h-3 w-3" />
                <span>{APP_NAME}</span>
              </div>
              <p className="whitespace-pre-line">{msg.content}</p>
            </div>
          );
        })}
        {children}
        {agentRunning && (
          <AgentStatusIndicator
            state={phaseState}
            label={phaseLabel}
            elapsedMs={phaseElapsedMs}
          />
        )}
        <div ref={bottomAnchorRef} />
      </div>
    </section>
  );
}
