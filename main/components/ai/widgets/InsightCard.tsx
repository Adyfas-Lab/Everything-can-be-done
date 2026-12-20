"use client";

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
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${toneStyles.badge}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${toneStyles.dot}`} />
            Terverifikasi
          </span>
        ) : null
      }
    >
      <div className="space-y-3">
        <p className="text-[12.5px] leading-[1.6] font-normal text-[#374151]">{summary}</p>

        {highlights && highlights.length > 0 && (
          <ul className="space-y-1.5 rounded-xl bg-[#f8fafc] p-3">
            {highlights.map((point) => (
              <li
                key={point}
                className="flex items-start gap-2 text-[12px] leading-[1.5] font-normal text-[#525d6b]"
              >
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#4285f4]" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        )}

        {evidenceRef && (
          <div className="border-t border-[#f0f3f7] pt-2 text-[11px] font-normal text-[#646d7a]">
            Bukti rujukan: <span className="font-medium text-[#374151]">{evidenceRef}</span>
          </div>
        )}
      </div>
    </WidgetCardShell>
  );
}
