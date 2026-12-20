"use client";

import { Check } from "lucide-react";
import { getToneClasses } from "@/lib/ai-ui/format";
import type { InsightCardProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

export function InsightCard({
  title,
  summary,
  tone = "netral",
  evidenceRef,
  highlights,
  loading,
  error,
}: InsightCardProps) {
  const toneStyles = getToneClasses(tone);

  return (
    <WidgetCardShell
      title={title}
      loading={loading}
      error={error}
      empty={!summary}
      emptyMessage="Belum ada ringkasan insight dari hasil tool."
      badge={
        evidenceRef ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
            <Check
              className={`h-4 w-4 ${toneStyles.text}`}
              strokeWidth={1.5}
              aria-hidden="true"
            />
            Terverifikasi
          </span>
        ) : null
      }
    >
      <div className="space-y-3">
        <p className="text-sm leading-relaxed font-normal text-ink">
          {summary}
        </p>

        {highlights && highlights.length > 0 && (
          <ul className="space-y-2 rounded-lg border border-line bg-surface-warm p-3.5">
            {highlights.map((point) => (
              <li
                key={point}
                className="flex items-start gap-2 text-xs leading-relaxed font-normal text-ink-secondary"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        )}

        {evidenceRef && (
          <div className="border-t border-line pt-3 text-xs font-normal text-ink-muted">
            Bukti rujukan:{" "}
            <span className="font-medium text-ink-secondary">{evidenceRef}</span>
          </div>
        )}
      </div>
    </WidgetCardShell>
  );
}
