"use client";

import { useRef, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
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
    <div className="space-y-3 rounded-xl border border-line bg-surface-warm p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-secondary">
          Unggah data
        </span>
        <div className="inline-flex rounded-lg border border-line bg-surface p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setJenis("penjualan")}
            className={`rounded-md px-2 py-1 font-medium transition-colors ${
              jenis === "penjualan"
                ? "bg-accent-soft text-accent-hover"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            Penjualan
          </button>
          <button
            type="button"
            onClick={() => setJenis("income")}
            className={`rounded-md px-2 py-1 font-medium transition-colors ${
              jenis === "income"
                ? "bg-accent-soft text-accent-hover"
                : "text-ink-secondary hover:text-ink"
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
        className={`cursor-pointer rounded-xl border border-dashed px-3 py-4 text-center transition-colors ${
          dragging
            ? "border-accent bg-accent-soft"
            : "border-line-strong bg-surface hover:border-accent/50"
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
        <FileSpreadsheet
          className="mx-auto mb-2 h-4 w-4 text-accent"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <p className="text-[13px] font-medium text-ink">
          Tarik file atau klik untuk unggah {jenis}
        </p>
        <p className="mt-1 text-xs text-ink-muted">CSV / XLSX · Maks 5 MB</p>
      </div>

      {uploading && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken">
          <div
            className="h-full bg-accent transition-[width] duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {error && (
        <p className="rounded-lg border border-danger/20 bg-danger-soft px-2.5 py-1.5 text-xs text-danger">
          {error}
        </p>
      )}

      {files.length > 0 && (
        <div className="space-y-1">
          {files.map((f) => (
            <div
              key={f.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface px-2.5 py-2 text-xs"
            >
              <span className="truncate font-medium text-ink">{f.nama}</span>
              <span className="shrink-0 text-ink-muted">
                {f.jenis} · {f.rowCount} baris
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
