"use client";
import { PlanPanel } from "@/components/system/PlanPanel";

import { useEffect, useRef, useState } from "react";
import { APP_NAME } from "@/lib/brand";
import type { SidebarThread } from "@/lib/type/sidebar-types";
import { ChevronDown, FileSpreadsheet, Trash2 } from "lucide-react";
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
  sentTargets?: string[];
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
  sentTargets,
  phaseElapsedMs,
}: SidebarMessageListProps) {
  const [recentOpen, setRecentOpen] = useState(true);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!autoScroll) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    bottomAnchorRef.current?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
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
      className="athena-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-2"
      aria-label="Riwayat percakapan dan chat"
    >
      {threads.length > 1 && (
        <div className="mb-3 border-b border-[#E5E7EB] pb-2">
          <button
            type="button"
            aria-expanded={recentOpen}
            onClick={() => setRecentOpen((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-[6px] px-1.5 py-1 text-left transition-colors hover:bg-[#F3F4F6]"
          >
            <span className="text-xs font-medium text-ink-secondary">
              Percakapan terbaru ({threads.length})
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
                      className="ml-1.5 grid min-h-6 min-w-6 place-items-center rounded p-0.5 text-[#5f6874] opacity-100 transition md:opacity-0 group-hover:opacity-100 focus-within:opacity-100 focus-visible:opacity-100 hover:bg-white hover:text-rose-600 max-md:min-h-11 max-md:min-w-11"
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

      {activeThread.messages.length > 0 && activeThread.dateLabel && (
        <div className="my-3 text-center text-xs font-normal text-ink-muted">
          {activeThread.dateLabel}
        </div>
      )}

      <div className="space-y-3">
        {activeThread.messages.map((msg) => {
          if (msg.plan) return <PlanPanel key={msg.id} steps={msg.plan} />;
          if (msg.role === "user") {
            return (
              <div
                key={msg.id}
                className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2.5 text-[13px] leading-[18px] text-[#374151]"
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
                          <div className="text-[10px] text-[#5f6874]">
                            {att.name.split(".").pop()?.toUpperCase()}
                            {typeof att.rowCount === "number"
                              ? ` · ${att.rowCount} baris`
                              : ""}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <p className="whitespace-pre-line wrap-anywhere">
                  {msg.content}
                </p>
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
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#0066FF]">
                <span>{APP_NAME}</span>
              </div>
              <p className="whitespace-pre-line wrap-anywhere">{msg.content}</p>
            </div>
          );
        })}
        {children}
        {agentRunning && (
          <AgentStatusIndicator
            sentTargets={sentTargets}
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
