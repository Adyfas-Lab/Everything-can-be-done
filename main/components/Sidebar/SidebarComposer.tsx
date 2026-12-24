"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import type { PendingChatFile } from "@/lib/chat-attachments";
import {
  AttachmentChips,
  AttachmentTrigger,
  usePendingAttachments,
} from "./ChatAttachments";

type SidebarComposerProps = {
  onSend: (prompt: string, files: PendingChatFile[]) => void;
  disabled?: boolean;
  disabledReason?: string;
};

export function SidebarComposer({
  onSend,
  disabled = false,
  disabledReason,
}: SidebarComposerProps) {
  const [prompt, setPrompt] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const {
    attachments,
    error: attachmentError,
    addFiles,
    removeAttachment,
    setAttachmentJenis,
    clearAttachments,
  } = usePendingAttachments();

  const resizeTextarea = () => {
    const el = textareaRef.current;
    if (!el) return;

    el.style.height = "auto";
    const maxHeight = 160;
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  };

  useEffect(() => {
    resizeTextarea();
  }, [prompt]);

  function submit() {
    if (disabled) return;
    const clean =
      prompt.trim() ||
      (attachments.length > 0 ? "Analisis file yang saya lampirkan." : "");
    if (!clean) return;
    const files: PendingChatFile[] = attachments.map((item) => ({
      file: item.file,
      jenis: item.jenis,
    }));
    setPrompt("");
    clearAttachments();
    onSend(clean, files);
  }

  return (
    <div className="flex-none bg-white/70 p-3">
      <div className="rounded-[13px] border border-[#e1e6ed] bg-white p-3 shadow-[0_3px_10px_rgba(20,30,45,0.04)]">
        <label htmlFor="sidebar-prompt" className="sr-only">
          Pesan untuk Athena
        </label>
        <AttachmentChips
          attachments={attachments}
          disabled={disabled}
          onRemove={removeAttachment}
          onJenisChange={setAttachmentJenis}
        />
        <textarea
          ref={textareaRef}
          id="sidebar-prompt"
          value={prompt}
          disabled={disabled}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (!disabled) submit();
            }
          }}
          placeholder={disabledReason ?? "Tulis pesan..."}
          rows={1}
          className="max-h-[160px] min-h-[36px] w-full resize-none overflow-y-hidden border-0 bg-transparent text-[11px] leading-relaxed text-[#17191c] placeholder-[#8c95a0] outline-none disabled:cursor-not-allowed disabled:opacity-60"
        />

        {attachmentError && (
          <p className="mt-1 text-[10px] font-medium text-[#be123c]">
            {attachmentError}
          </p>
        )}

        <div className="mt-1.5 flex items-center justify-between">
          <AttachmentTrigger
            onFiles={addFiles}
            disabled={disabled}
          />
          <button
            type="button"
            disabled={disabled || (!prompt.trim() && attachments.length === 0)}
            onClick={submit}
            aria-label="Kirim pesan"
            className="grid h-[31px] w-[31px] place-items-center rounded-[9px] bg-[#2868d7] text-white transition hover:bg-[#1f56b8] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
