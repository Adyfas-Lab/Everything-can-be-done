"use client";

import { APP_NAME } from "@/lib/brand";

type AgentStatusIndicatorProps = {
  state: "thinking" | "working" | "done";
  label?: string | null;
  elapsedMs?: number;
};

export function AgentStatusIndicator({
  state,
  label,
  elapsedMs,
}: AgentStatusIndicatorProps) {
  const title = state === "working" ? "Working" : "Thinking";
  const action =
    label ??
    (state === "working"
      ? "Sedang mengerjakan permintaan"
      : "Menyusun jawaban");
  const seconds =
    typeof elapsedMs === "number" && elapsedMs > 0
      ? Math.max(1, Math.round(elapsedMs / 1000))
      : null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-[12px] border border-[#e1e6ed] bg-[#f8fafc] px-3.5 py-3 text-[11px] leading-[1.6]"
    >
      <div className="mb-1 flex items-center gap-1.5 font-extrabold text-[#4285f4]">
        <span className="athena-status-pulse h-1.5 w-1.5 rounded-full bg-[#4285f4]" />
        <span>{APP_NAME}</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#5b6571]">
        <span className="font-semibold text-[#17191c]">{title}</span>
        <span className="athena-dots inline-flex items-center gap-0.5" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        <span className="text-[#69727d]">{action}</span>
        {seconds !== null && (
          <span className="ml-auto text-[10px] text-[#9aa2ad] tabular-nums">
            {seconds}s
          </span>
        )}
      </div>
    </div>
  );
}
