"use client";

import { useEffect, useRef } from "react";
import { SparkleIcon } from "@/components/Sidebar/sidebar-icons";
import { APP_NAME } from "@/lib/brand";
import type { SidebarThread } from "@/lib/type/sidebar-types";

type MessageListProps = {
  thread: SidebarThread;
  isAgentRunning?: boolean;
};

export function MessageList({
  thread,
  isAgentRunning = false,
}: MessageListProps) {
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [thread.id, thread.messages.length, isAgentRunning]);

  return (
    <div className="space-y-3">
      <div className="my-3 text-center text-[9px] font-bold tracking-[0.08em] text-[#9aa2ad] uppercase">
        {thread.dateLabel}
      </div>

      {thread.messages.map((msg) => {
        if (msg.role === "user") {
          return (
            <div
              key={msg.id}
              className="rounded-[12px] bg-[#f5f7fa] px-3.5 py-2.5 text-[11px] leading-[1.6] text-[#454f5b]"
            >
              <p className="whitespace-pre-line">{msg.content}</p>
              <div className="mt-1 text-right text-[9px] text-[#9aa3b0]">
                {msg.timestamp}
              </div>
            </div>
          );
        }

        if (msg.role === "system") {
          return (
            <div
              key={msg.id}
              className="rounded-[10px] border border-[#e7ecf2] bg-[#fafbfd] px-3 py-2 text-[10px] leading-relaxed text-[#6b7686]"
            >
              {msg.content}
            </div>
          );
        }

        return (
          <div
            key={msg.id}
            className={`text-[11px] leading-[1.65] ${
              msg.isError
                ? "rounded-[10px] border border-rose-200 bg-rose-50/70 px-3 py-2 text-rose-700"
                : "text-[#4e5968]"
            }`}
          >
            <div className="mb-1 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-extrabold text-[#4285f4]">
                <SparkleIcon className="h-3 w-3" />
                <span>{APP_NAME}</span>
              </div>
              <span className="text-[9px] text-[#9aa3b0]">{msg.timestamp}</span>
            </div>
            <p className="whitespace-pre-line">{msg.content}</p>
          </div>
        );
      })}

      {isAgentRunning && (
        <div className="flex items-center gap-2 rounded-[10px] border border-[#dce6f5] bg-[#edf4ff]/70 px-3 py-2 text-[11px] text-[#2868d7]">
          <span className="h-2 w-2 animate-ping rounded-full bg-[#4285f4]" />
          <span>{APP_NAME} sedang menjalankan tool analisis...</span>
        </div>
      )}

      <div ref={bottomAnchorRef} />
    </div>
  );
}
