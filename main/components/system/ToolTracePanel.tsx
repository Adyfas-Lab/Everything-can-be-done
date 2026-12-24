"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

export type ToolTraceEntry = {
  traceId: string;
  tool: string;
  argsRingkas: string;
  status: "running" | "ok" | "rejected" | "error";
  durasiMs?: number;
  ringkasan?: string;
  startedAt: string;
};

function traceMeta(status: ToolTraceEntry["status"]): {
  label: string;
  dot: string;
  text: string;
} {
  switch (status) {
    case "ok":
      return { label: "Selesai", dot: "bg-positive", text: "text-positive" };
    case "running":
      return { label: "Berjalan", dot: "bg-accent", text: "text-accent" };
    case "rejected":
      return { label: "Ditolak", dot: "bg-warning", text: "text-warning" };
    case "error":
      return { label: "Gagal", dot: "bg-danger", text: "text-danger" };
  }
}

export function ToolTracePanel({
  traces,
  defaultOpen = false,
}: {
  traces: ToolTraceEntry[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  if (traces.length === 0) return null;

  return (
    <div className="rounded-xl border border-line bg-surface-warm p-3">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex w-full items-center justify-between text-left"
      >
        <span className="text-xs font-medium text-ink-secondary">
          Jejak tool ({traces.length})
        </span>
        <ChevronDown
          className={`h-4 w-4 text-ink-muted transition-transform ${
            open ? "rotate-0" : "-rotate-90"
          }`}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul className="mt-2.5 space-y-2">
          {traces.map((trace) => {
            const meta = traceMeta(trace.status);
            return (
              <li
                key={trace.traceId}
                className="rounded-lg border border-line bg-surface p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono font-medium text-ink">
                    {trace.tool}
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    {trace.durasiMs !== undefined && (
                      <span className="text-xs text-ink-muted tabular-nums">
                        {trace.durasiMs} ms
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1.5 font-medium ${meta.text}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${meta.dot}`}
                      />
                      {meta.label}
                    </span>
                  </div>
                </div>
                <div className="mt-1 truncate text-xs text-ink-muted">
                  Arg: {trace.argsRingkas}
                </div>
                {trace.ringkasan && (
                  <div className="mt-1 text-xs leading-relaxed text-ink-secondary">
                    {trace.ringkasan}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
