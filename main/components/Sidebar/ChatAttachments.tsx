"use client";

import { useRef, useState } from "react";
import { FileSpreadsheet, Paperclip, X } from "lucide-react";
import {
  MAX_CHAT_FILES,
  formatFileSize,
  validateChatFile,
} from "@/lib/chat-attachments";
import type { FileJenis } from "@/lib/analysis/types";

export type PendingChatAttachment = {
  id: string;
  file: File;
  jenis: FileJenis;
};

export function usePendingAttachments() {
  const [attachments, setAttachments] = useState<PendingChatAttachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const attachmentsRef = useRef<PendingChatAttachment[]>([]);
  const counterRef = useRef(1);

  function updateAttachments(next: PendingChatAttachment[]) {
    attachmentsRef.current = next;
    setAttachments(next);
  }

  function addFiles(list: FileList | File[] | null) {
    if (!list) return;
    const incoming = Array.from(list);
    if (incoming.length === 0) return;
    const next = [...attachmentsRef.current];
    let nextError: string | null = null;
    for (const file of incoming) {
      const validationError = validateChatFile(file);
      if (validationError) {
        nextError = validationError;
        continue;
      }
      if (next.length >= MAX_CHAT_FILES) {
        nextError = `Maksimal ${MAX_CHAT_FILES} file per pesan.`;
        break;
      }
      const duplicate = next.some(
        (item) => item.file.name === file.name && item.file.size === file.size,
      );
      if (duplicate) continue;
      next.push({
        id: `att-${counterRef.current}`,
        file,
        jenis: "penjualan",
      });
      counterRef.current += 1;
    }
    setError(nextError);
    updateAttachments(next);
  }

  function removeAttachment(id: string) {
    updateAttachments(attachmentsRef.current.filter((item) => item.id !== id));
    setError(null);
  }

  function setAttachmentJenis(id: string, jenis: FileJenis) {
    updateAttachments(
      attachmentsRef.current.map((item) =>
        item.id === id ? { ...item, jenis } : item,
      ),
    );
  }

  function clearAttachments() {
    updateAttachments([]);
    setError(null);
  }

  return {
    attachments,
    error,
    setError,
    addFiles,
    removeAttachment,
    setAttachmentJenis,
    clearAttachments,
  };
}

export function AttachmentTrigger({
  id,
  onFiles,
  disabled = false,
  className,
}: {
  id?: string;
  onFiles: (files: FileList | null) => void;
  disabled?: boolean;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        aria-label="Lampirkan file CSV atau XLSX"
        title="Lampirkan file CSV/XLSX"
        className={
          className ??
          "grid h-8 w-8 place-items-center rounded-[9px] text-[#5b6571] transition hover:bg-[#f2f5f9] hover:text-[#17191c] disabled:cursor-not-allowed disabled:opacity-45"
        }
      >
        <Paperclip className="h-4 w-4" aria-hidden="true" />
      </button>
      <input
        id={id}
        ref={inputRef}
        type="file"
        accept=".csv,.xlsx"
        multiple
        className="hidden"
        onChange={(event) => {
          onFiles(event.target.files);
          event.target.value = "";
        }}
      />
    </>
  );
}

export function AttachmentChips({
  attachments,
  disabled = false,
  onRemove,
  onJenisChange,
}: {
  attachments: PendingChatAttachment[];
  disabled?: boolean;
  onRemove: (id: string) => void;
  onJenisChange: (id: string, jenis: FileJenis) => void;
}) {
  if (attachments.length === 0) return null;

  return (
    <div className="mb-2 space-y-1.5">
      {attachments.map((item) => (
        <div
          key={item.id}
          className="flex items-center gap-2 rounded-[10px] border border-[#e5e8ed] bg-[#f8fafc] px-2.5 py-1.5"
        >
          <FileSpreadsheet
            className="h-3.5 w-3.5 shrink-0 text-[#2868d7]"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[11px] font-medium text-[#17191c]">
              {item.file.name}
            </div>
            <div className="text-[10px] text-[#8c95a0]">
              {formatFileSize(item.file.size)}
            </div>
          </div>
          <div className="inline-flex shrink-0 rounded-md border border-[#e5e8ed] bg-white p-0.5 text-[10px]">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onJenisChange(item.id, "penjualan")}
              className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
                item.jenis === "penjualan"
                  ? "bg-[#eaf2ff] text-[#2868d7]"
                  : "text-[#8c95a0] hover:text-[#17191c]"
              }`}
            >
              Penjualan
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onJenisChange(item.id, "income")}
              className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
                item.jenis === "income"
                  ? "bg-[#eaf2ff] text-[#2868d7]"
                  : "text-[#8c95a0] hover:text-[#17191c]"
              }`}
            >
              Income
            </button>
          </div>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onRemove(item.id)}
            aria-label={`Hapus lampiran ${item.file.name}`}
            className="grid h-5 w-5 shrink-0 place-items-center rounded text-[#8c95a0] transition hover:bg-white hover:text-[#be123c] disabled:opacity-40"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
