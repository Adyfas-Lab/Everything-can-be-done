"use client";

import type { ReactNode } from "react";
import { CANVAS_GRID_CLASS } from "@/lib/ai-ui/layout";
import type {
  ActionDecisionHandler,
  CanvasTree,
  WorkspaceSnapshotData,
} from "@/lib/ai-ui/schemas";
import type {
  ResolvedCanvasWidget,
  SelfCheckResult,
} from "@/lib/analysis/types";

export type TemplateComponentProps = {
  snapshot?: (WorkspaceSnapshotData & { canvas?: ResolvedCanvasWidget[] }) | null;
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-line bg-surface px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-xl leading-snug font-semibold tracking-tight text-ink">
            {title}
          </h2>
          <p className="mt-1 text-xs leading-relaxed font-normal text-ink-secondary">
            {description}
          </p>
        </div>

        {selfCheck && (
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-medium ${
              selfCheck.lulus ? "text-positive" : "text-warning"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                selfCheck.lulus ? "bg-positive" : "bg-warning"
              }`}
            />
            Pemeriksaan {selfCheck.lulus ? "lulus" : "perlu dicek"}
          </span>
        )}
      </div>

      <div className={CANVAS_GRID_CLASS}>{children}</div>
    </div>
  );
}
