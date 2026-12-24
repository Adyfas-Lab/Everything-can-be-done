"use client";

import { useEffect, useRef } from "react";
import { APP_NAME } from "@/lib/brand";
import type { SidebarThread } from "@/lib/type/sidebar-types";

type MessageListProps = {
  thread: SidebarThread;
  isAgentRunning?: boolean;
  autoScroll?: boolean;
};

export function MessageList({
  thread,
  isAgentRunning = false,
  autoScroll = true,
}: MessageListProps) {
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!autoScroll) return;
    bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [autoScroll, thread.id, thread.messages.length, isAgentRunning]);

  return (
    <div className="space-y-3.5">
      <div className="my-3 text-center text-xs font-normal text-ink-muted">
        {thread.dateLabel}
      </div>

      {thread.messages.map((msg) => {
        if (msg.role === "user") {
          return (
            <div
              key={msg.id}
              className="rounded-xl bg-surface-sunken px-3.5 py-3 text-[13px] leading-relaxed text-ink"
            >
              <p className="whitespace-pre-line">{msg.content}</p>
              <div className="mt-1.5 text-right text-xs text-ink-muted">
                {msg.timestamp}
              </div>
            </div>
          );
        }

        if (msg.role === "system") {
          return (
            <div
              key={msg.id}
              className="rounded-lg border border-line bg-surface-warm px-3 py-2 text-xs leading-relaxed text-ink-secondary"
            >
              {msg.content}
            </div>
          );
        }

        return (
          <div
            key={msg.id}
            className={`text-[13px] leading-relaxed ${
              msg.isError
                ? "rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-danger"
                : "text-ink-secondary"
            }`}
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-ink">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                <span>{APP_NAME}</span>
              </div>
              <span className="text-xs text-ink-muted">{msg.timestamp}</span>
            </div>
            <p className="whitespace-pre-line">{msg.content}</p>
          </div>
        );
      })}

      {isAgentRunning && (
        <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-warm px-3 py-2 text-xs text-ink-secondary">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
          <span>{APP_NAME} sedang menjalankan tool analisis...</span>
        </div>
      )}

      <div ref={bottomAnchorRef} />
    </div>
  );
}
