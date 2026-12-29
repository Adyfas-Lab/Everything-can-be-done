"use client";

import type { SourceDetailWidgetProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

function sourceLabel(label: string, fallback: string) {
  const cleaned = label
    .replace(/\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b/gi, "")
    .trim();
  return cleaned && !/[{}]/.test(cleaned) ? cleaned : fallback;
}

export function SourceDetailWidget({
  title,
  files,
  loading,
  error,
}: SourceDetailWidgetProps) {
  return (
    <WidgetCardShell
      title={sourceLabel(title, "Sumber data")}
      loading={loading}
      error={error ? "Sumber data belum dapat dimuat." : null}
    >
      {files.length ? (
        files.map((file, index) => (
          <div
            key={index}
            className="flex items-center justify-between gap-3 border-b border-line py-3 text-sm"
          >
            <div className="min-w-0 wrap-anywhere">
              {sourceLabel(file.name, "Sumber data")}
              <p className="text-xs text-ink-muted">
                {file.status === "error"
                  ? "Perlu diperiksa"
                  : file.rowCount
                    ? "Data tersedia"
                    : "Belum ada data"}
              </p>
            </div>
            <span className="shrink-0 tabular-nums">{file.rowCount} baris</span>
          </div>
        ))
      ) : (
        <p className="text-sm text-ink-muted">Belum ada sumber data.</p>
      )}
    </WidgetCardShell>
  );
}
