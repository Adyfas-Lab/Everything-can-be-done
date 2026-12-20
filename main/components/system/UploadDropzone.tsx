"use client";

import { useRef, useState } from "react";
import { FileSpreadsheetIcon } from "@/components/Sidebar/sidebar-icons";
import type { FileJenis, UploadedFileSummary } from "@/lib/analysis/types";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT = [".csv", ".xlsx"];

type UploadDropzoneProps = {
  files: UploadedFileSummary[];
  onUpload: (file: File, jenis: FileJenis) => Promise<{ ok: boolean; error?: string }>;
};

export function UploadDropzone({ files, onUpload }: UploadDropzoneProps) {
  const [jenis, setJenis] = useState<FileJenis>("penjualan");
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function processFile(file: File) {
    setError(null);
    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXT.some((ext) => lower.endsWith(ext))) {
      setError("Format file harus .csv atau .xlsx.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Ukuran file maksimal 5 MB.");
      return;
    }

    setUploading(true);
    setProgress(35);
    const res = await onUpload(file, jenis);
    setProgress(res.ok ? 100 : 0);
    setUploading(false);
    if (!res.ok) {
      setError(res.error ?? "Gagal memproses file.");
    }
  }

  return (
    <div className="space-y-2 rounded-[12px] border border-[#e3e8f0] bg-[#fafbfd] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold tracking-[0.04em] text-[#5a6575] uppercase">
          Upload Data
        </span>
        <div className="inline-flex rounded-lg border border-[#e1e6ed] bg-white p-0.5 text-[10px]">
          <button
            type="button"
            onClick={() => setJenis("penjualan")}
            className={`rounded-md px-2 py-0.5 font-semibold ${
              jenis === "penjualan"
                ? "bg-[#4285f4] text-white"
                : "text-[#5f6b7a]"
            }`}
          >
            Penjualan
          </button>
          <button
            type="button"
            onClick={() => setJenis("income")}
            className={`rounded-md px-2 py-0.5 font-semibold ${
              jenis === "income" ? "bg-[#4285f4] text-white" : "text-[#5f6b7a]"
            }`}
          >
            Income
          </button>
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const dropped = e.dataTransfer.files?.[0];
          if (dropped) void processFile(dropped);
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`cursor-pointer rounded-xl border border-dashed px-3 py-3 text-center transition ${
          dragging
            ? "border-[#4285f4] bg-[#edf4ff]"
            : "border-[#cfd8e4] bg-white hover:border-[#4285f4]"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.xlsx"
          className="hidden"
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            if (chosen) void processFile(chosen);
            e.target.value = "";
          }}
        />
        <FileSpreadsheetIcon className="mx-auto mb-1 h-4 w-4 text-[#4285f4]" />
        <p className="text-[11px] font-semibold text-[#2d3744]">
          Tarik file atau klik untuk unggah {jenis}
        </p>
        <p className="text-[9px] text-[#8a94a2]">CSV / XLSX · Maks 5 MB</p>
      </div>

      {uploading && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full bg-[#4285f4] transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[10px] text-rose-700">
          {error}
        </p>
      )}

      {files.length > 0 && (
        <div className="space-y-1">
          {files.map((f) => (
            <div
              key={f.id}
              className="flex items-center justify-between rounded-lg border border-[#e8edf4] bg-white px-2.5 py-1.5 text-[10px]"
            >
              <span className="truncate font-semibold text-[#2c3542]">
                {f.nama}
              </span>
              <span className="shrink-0 text-[#7c8796]">
                {f.jenis} · {f.rowCount} baris
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
