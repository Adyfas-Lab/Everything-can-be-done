"use client";

import Image from "next/image";
import { APP_NAME } from "@/lib/brand";

type AgentStatusIndicatorProps = {
  state: "thinking" | "working" | "done";
  label?: string | null;
  sentTargets?: string[];
  elapsedMs?: number;
};

export function AgentStatusIndicator({
  state,
  label,
  sentTargets,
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
        <Image
          src="/Logo/Logo-Black-WithoutText.png"
          alt=""
          width={18}
          height={18}
          className={`size-[18px] shrink-0 object-contain ${state === "done" ? "" : "athena-status-logo"}`}
        />
        <span>{APP_NAME}</span>
      </div>
      {!!sentTargets?.length && (
        <ul
          aria-label="Pilihan yang dikirim"
          className="mb-2 flex flex-wrap gap-1"
        >
          {sentTargets.map((target, index) => (
            <li
              key={index}
              className="max-w-full rounded-md bg-blue-50 px-2 py-1 wrap-anywhere text-blue-700"
            >
              {target}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#5b6571]">
        <span className="font-semibold text-[#17191c]">{title}</span>
        <span
          className="athena-dots inline-flex items-center gap-0.5"
          aria-hidden="true"
        >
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
