"use client";

import { useState } from "react";
import type { ToolTraceEntry } from "@/lib/agent/trace";
import { ChevronDownIcon } from "@/components/Sidebar/sidebar-icons";

function traceBadge(status: ToolTraceEntry["status"]): string {
  switch (status) {
    case "ok":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "running":
      return "border-blue-200 bg-blue-50 text-blue-700";
    case "rejected":
      return "border-amber-200 bg-amber-50 text-amber-700";
    case "error":
      return "border-rose-200 bg-rose-50 text-rose-700";
  }
}

export function ToolTracePanel({ traces }: { traces: ToolTraceEntry[] }) {
  const [open, setOpen] = useState(false);

  if (traces.length === 0) return null;

  return (
    <div className="rounded-[12px] border border-[#e4e9f0] bg-[#fafbfd] p-2.5">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between text-left"
      >
        <span className="text-[9px] font-extrabold tracking-[0.08em] text-[#7c8796] uppercase">
          Jejak Tool ({traces.length})
        </span>
        <ChevronDownIcon
          className={`h-3 w-3 text-[#8a94a2] transition-transform ${
            open ? "rotate-0" : "-rotate-90"
          }`}
        />
      </button>

      {open && (
        <ul className="mt-2 space-y-1.5">
          {traces.map((trace) => (
            <li
              key={trace.traceId}
              className="rounded-lg border border-[#e9eef4] bg-white p-2 text-[10px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-[#252d38]">
                  {trace.tool}
                </span>
                <div className="flex items-center gap-1.5">
                  {trace.durasiMs !== undefined && (
                    <span className="text-[9px] text-[#8b95a3]">
                      {trace.durasiMs} ms
                    </span>
                  )}
                  <span
                    className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${traceBadge(
                      trace.status,
                    )}`}
                  >
                    {trace.status}
                  </span>
                </div>
              </div>
              <div className="mt-1 truncate text-[9px] text-[#7a8594]">
                Arg: {trace.argsRingkas}
              </div>
              {trace.ringkasan && (
                <div className="mt-0.5 text-[10px] text-[#4c5868]">
                  {trace.ringkasan}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
