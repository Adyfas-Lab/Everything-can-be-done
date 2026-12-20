"use client";

import type { SourceDetailWidgetProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

export function SourceDetailWidget({
  title,
  subtitle,
  files,
  period,
  datasetVersion,
  formulaSummary,
  selfCheck,
  loading,
  error,
}: SourceDetailWidgetProps) {
  const hasChecks = Boolean(selfCheck && selfCheck.pemeriksaan.length > 0);
  const passed = selfCheck?.lulus ?? false;

  return (
    <WidgetCardShell
      title={title}
      subtitle={subtitle}
      loading={loading}
      error={error}
      badge={
        selfCheck ? (
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
              passed ? "text-positive" : "text-warning"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                passed ? "bg-positive" : "bg-warning"
              }`}
            />
            Pemeriksaan {passed ? "lulus" : "perlu dicek"}
          </span>
        ) : null
      }
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="text-xs font-medium text-ink-secondary">
            Sumber file dan definisi metrik
          </div>

          {files.length > 0 ? (
            <div className="space-y-2">
              {files.map((f) => (
                <div
                  key={`${f.name}-${f.jenis}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-warm px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-ink">
                      {f.name}
                    </div>
                    <div className="mt-0.5 text-xs font-normal text-ink-muted">
                      {f.jenis} · {f.status}
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-normal tabular-nums text-ink-secondary">
                    {f.rowCount} baris
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-line-strong bg-surface-warm px-3.5 py-3 text-xs leading-relaxed font-normal text-ink-secondary">
              Menggunakan dataset demo atau belum ada file diunggah.
            </div>
          )}

          {(period || datasetVersion || formulaSummary) && (
            <div className="space-y-1 rounded-lg border border-line bg-surface-warm p-3.5 text-xs leading-relaxed font-normal text-ink-secondary">
              {period && (
                <div>
                  <span className="font-medium text-ink">Periode:</span>{" "}
                  {period}
                </div>
              )}
              {datasetVersion && (
                <div>
                  <span className="font-medium text-ink">Versi:</span>{" "}
                  {datasetVersion}
                </div>
              )}
              {formulaSummary && (
                <div>
                  <span className="font-medium text-ink">Rumus:</span>{" "}
                  {formulaSummary}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="text-xs font-medium text-ink-secondary">
            Pemeriksaan perhitungan
          </div>

          {hasChecks && selfCheck ? (
            <ul className="space-y-2">
              {selfCheck.pemeriksaan.map((item) => (
                <li
                  key={item.kode}
                  className="flex items-start justify-between gap-3 rounded-lg border border-line bg-surface-warm px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-ink">{item.nama}</div>
                    <div className="mt-1 text-xs leading-relaxed font-normal text-ink-muted">
                      {item.detail}
                    </div>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-medium ${
                      item.lulus ? "text-positive" : "text-danger"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        item.lulus ? "bg-positive" : "bg-danger"
                      }`}
                    />
                    {item.lulus ? "Lulus" : "Gagal"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-lg border border-dashed border-line-strong bg-surface-warm px-3.5 py-3 text-xs leading-relaxed font-normal text-ink-secondary">
              Jalankan perhitungan atau muat data demo untuk melihat hasil
              pemeriksaan.
            </div>
          )}
        </div>
      </div>
    </WidgetCardShell>
  );
}
