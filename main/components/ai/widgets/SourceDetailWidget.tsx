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
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
              passed
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-amber-200 bg-amber-50 text-amber-800"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                passed ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            Self-Check {passed ? "Lulus" : "Perlu Dicek"}
          </span>
        ) : null
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2.5">
          <div className="text-[11.5px] font-medium text-[#646d7a]">
            Sumber file & definisi metrik
          </div>

          {files.length > 0 ? (
            <div className="space-y-1.5">
              {files.map((f) => (
                <div
                  key={`${f.name}-${f.jenis}`}
                  className="flex items-center justify-between rounded-xl border border-[#eef1f6] bg-[#fafbfd] px-3 py-2 text-[12px]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-[#17191c]">
                      {f.name}
                    </div>
                    <div className="text-[11px] font-normal text-[#646d7a]">
                      Jenis: {f.jenis} · Status: {f.status}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md bg-white px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#475364]">
                    {f.rowCount} baris
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#e4e9f0] bg-[#fafbfd] px-3 py-2.5 text-[12px] leading-[1.5] font-normal text-[#646d7a]">
              Menggunakan dataset demo atau belum ada file diunggah.
            </div>
          )}

          {(period || datasetVersion || formulaSummary) && (
            <div className="rounded-xl border border-[#eef1f6] bg-[#f8fafc] p-3 text-[12px] leading-[1.55] font-normal text-[#525d6b]">
              {period && (
                <div>
                  <span className="font-medium text-[#17191c]">Periode:</span>{" "}
                  {period}
                </div>
              )}
              {datasetVersion && (
                <div>
                  <span className="font-medium text-[#17191c]">
                    Template / Versi:
                  </span>{" "}
                  {datasetVersion}
                </div>
              )}
              {formulaSummary && (
                <div className="mt-1">
                  <span className="font-medium text-[#17191c]">Rumus:</span>{" "}
                  {formulaSummary}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          <div className="text-[11.5px] font-medium text-[#646d7a]">
            Verifikasi invarian deterministik
          </div>

          {hasChecks && selfCheck ? (
            <ul className="space-y-1.5">
              {selfCheck.pemeriksaan.map((item) => (
                <li
                  key={item.kode}
                  className="flex items-start justify-between gap-2 rounded-xl border border-[#eef1f6] bg-[#fafbfd] px-3 py-2 text-[12px]"
                >
                  <div>
                    <div className="font-medium text-[#17191c]">
                      {item.nama}
                    </div>
                    <div className="text-[11px] leading-[1.45] font-normal text-[#646d7a]">
                      {item.detail}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                      item.lulus
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-rose-200 bg-rose-50 text-rose-700"
                    }`}
                  >
                    {item.lulus ? "Lulus" : "Gagal"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-xl border border-dashed border-[#e4e9f0] bg-[#fafbfd] px-3 py-3 text-[12px] leading-[1.5] font-normal text-[#646d7a]">
              Jalankan perhitungan atau muat data demo untuk melihat hasil
              verifikasi invarian matematis.
            </div>
          )}
        </div>
      </div>
    </WidgetCardShell>
  );
}
