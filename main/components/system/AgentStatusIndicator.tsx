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
      className="rounded-xl border border-line bg-surface-warm px-3.5 py-3 text-xs leading-relaxed"
    >
      <div className="mb-1 flex items-center gap-1.5 font-medium text-ink">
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
              className="max-w-full rounded-md bg-surface-sunken px-2 py-1 wrap-anywhere text-ink-secondary"
            >
              {target}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-secondary">
        <span className="font-medium text-ink">{title}</span>
        <span
          className="athena-dots inline-flex items-center gap-0.5"
          aria-hidden="true"
        >
          <span />
          <span />
          <span />
        </span>
        <span>{action}</span>
        {seconds !== null && (
          <span className="ml-auto text-xs text-ink-muted tabular-nums">
            {seconds}s
          </span>
        )}
      </div>
    </div>
  );
}
