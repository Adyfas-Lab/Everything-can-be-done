"use client";

import type { ReactNode } from "react";
import { CANVAS_GRID_CLASS } from "@/lib/ai-ui/layout";
import type {
  ActionDecisionHandler,
  CanvasTree,
  WorkspaceSnapshotData,
} from "@/lib/ai-ui/schemas";
import type { SelfCheckResult } from "@/lib/analysis/types";

export type TemplateComponentProps = {
  snapshot?: WorkspaceSnapshotData | null;
  tree?: CanvasTree | null;
  onDecide?: ActionDecisionHandler;
  busyActionId?: string | null;
};

export function TemplateShell({
  title,
  description,
  selfCheck,
  children,
}: {
  title: string;
  description: string;
  selfCheck?: SelfCheckResult | null;
  children: ReactNode;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-[16px] border border-[#e6ebf1] bg-white px-5 py-4 shadow-[0_4px_16px_rgba(35,51,72,0.04)]">
        <div>
          <h2 className="text-[16px] font-extrabold tracking-[-0.02em] text-[#1c232d]">
            {title}
          </h2>
          <p className="mt-0.5 text-[12px] text-[#6d7887]">{description}</p>
        </div>

        {selfCheck && (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
              selfCheck.lulus
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-amber-200 bg-amber-50 text-amber-700"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                selfCheck.lulus ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            Self-Check: {selfCheck.lulus ? "Lulus" : "Perlu Dicek"}
          </span>
        )}
      </div>

      <div className={CANVAS_GRID_CLASS}>{children}</div>
    </div>
  );
}
