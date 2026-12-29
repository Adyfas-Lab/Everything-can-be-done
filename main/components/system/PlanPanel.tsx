"use client";

import type { PlanTask, PlanTaskStatus } from "@/lib/agent/state";

function statusMeta(status: PlanTaskStatus): {
  label: string;
  dot: string;
} {
  switch (status) {
    case "done":
      return { label: "Selesai", dot: "bg-positive" };
    case "in_progress":
      return { label: "Berjalan", dot: "bg-accent" };
    case "blocked":
      return { label: "Terblokir", dot: "bg-danger" };
    default:
      return { label: "Menunggu", dot: "bg-ink-muted" };
  }
}

export function PlanPanel({ steps }: { steps: PlanTask[] }) {
  if (steps.length === 0) return null;

  const done = steps.filter((s) => s.status === "done").length;
  return (
    <details
      key={String(done === steps.length)}
      open={done !== steps.length}
      className="py-1 text-xs text-ink-secondary"
    >
      <summary className="cursor-pointer font-medium">
        Rencana agen · {done} dari {steps.length} langkah selesai
      </summary>
      <ul className="mt-2 space-y-2">
        {steps.map((step) => {
          const meta = statusMeta(step.status);
          return (
            <li
              key={step.id}
              className="flex items-center justify-between gap-2 text-[13px]"
            >
              <span className="min-w-0 wrap-anywhere font-medium text-ink">
                {step.judul}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-ink-secondary">
                <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                {meta.label}
              </span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
