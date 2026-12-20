"use client";

import type { PlanTask, PlanTaskStatus } from "@/lib/agent/state";

function statusMeta(status: PlanTaskStatus): { label: string; cls: string } {
  switch (status) {
    case "done":
      return {
        label: "Selesai",
        cls: "border-emerald-200 bg-emerald-50 text-emerald-700",
      };
    case "in_progress":
      return {
        label: "Berjalan",
        cls: "border-blue-200 bg-blue-50 text-blue-700",
      };
    case "blocked":
      return {
        label: "Terblokir",
        cls: "border-rose-200 bg-rose-50 text-rose-700",
      };
    default:
      return {
        label: "Menunggu",
        cls: "border-slate-200 bg-slate-100 text-slate-600",
      };
  }
}

export function PlanPanel({ steps }: { steps: PlanTask[] }) {
  if (steps.length === 0) return null;

  return (
    <div className="rounded-[12px] border border-[#e4e9f0] bg-[#fafbfd] p-2.5">
      <div className="mb-2 text-[9px] font-extrabold tracking-[0.08em] text-[#7c8796] uppercase">
        Rencana Agen
      </div>
      <ul className="space-y-1.5">
        {steps.map((step) => {
          const meta = statusMeta(step.status);
          return (
            <li
              key={step.id}
              className="flex items-center justify-between gap-2 text-[11px]"
            >
              <span className="min-w-0 truncate font-medium text-[#303947]">
                {step.judul}
              </span>
              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold ${meta.cls}`}
              >
                {meta.label}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
