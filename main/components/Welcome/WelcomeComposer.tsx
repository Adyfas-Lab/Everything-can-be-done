"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import type { PendingChatFile } from "@/lib/chat-attachments";
import {
  AttachmentChips,
  AttachmentTrigger,
  usePendingAttachments,
} from "@/components/Sidebar/ChatAttachments";

const PLACEHOLDER_EXAMPLES = [
  "Kenapa laba bulan ini turun?",
  "Rekonsiliasi dana masuk dari penjualan",
  "Hitung harga impas produk terlaris",
  "Bandingkan omzet tiap produk bulan ini",
];

type WelcomeComposerProps = {
  disabled?: boolean;
  onSubmit: (
    prompt: string,
    files: PendingChatFile[],
  ) => Promise<{ ok: boolean; error?: string } | void> | void;
};

export function WelcomeComposer({
  disabled = false,
  onSubmit,
}: WelcomeComposerProps) {
  const [prompt, setPrompt] = useState("");
  const [focused, setFocused] = useState(false);
  const [exampleIndex, setExampleIndex] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const {
    attachments,
    error: attachmentError,
    addFiles,
    removeAttachment,
    setAttachmentJenis,
    clearAttachments,
  } = usePendingAttachments();

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const maxHeight = 200;
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [prompt]);

  useEffect(() => {
    if (focused) return;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduceMotion) return;

    const timer = window.setInterval(() => {
      setExampleIndex((index) => (index + 1) % PLACEHOLDER_EXAMPLES.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [focused]);

  async function submit() {
    if (disabled) return;
    const clean =
      prompt.trim() ||
      (attachments.length > 0 ? "Analisis file yang saya lampirkan." : "");
    if (!clean) return;
    const files: PendingChatFile[] = attachments.map((item) => ({
      file: item.file,
      jenis: item.jenis,
    }));
    setSubmitError(null);
    const result = await onSubmit(clean, files);
    if (result && !result.ok) {
      setSubmitError(result.error ?? "Gagal memulai percakapan.");
      return;
    }
    setPrompt("");
    clearAttachments();
  }

  return (
    <div className="athena-composer">
      <AttachmentChips
        attachments={attachments}
        disabled={disabled}
        onRemove={removeAttachment}
        onJenisChange={setAttachmentJenis}
      />
      <textarea
        ref={textareaRef}
        id="welcome-prompt"
        aria-label="Tanya Athena"
        value={prompt}
        disabled={disabled}
        onChange={(event) => setPrompt(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            void submit();
          }
        }}
        placeholder={`Contoh: ${PLACEHOLDER_EXAMPLES[exampleIndex]}`}
        rows={3}
        className="athena-composer-input"
      />

      {(attachmentError || submitError) && (
        <p className="mt-1.5 px-1 text-xs font-medium text-[#be123c]">
          {attachmentError ?? submitError}
        </p>
      )}

      <div className="athena-composer-footer">
        <div className="flex min-w-0 items-center gap-2">
          <AttachmentTrigger
            id="welcome-upload"
            onFiles={addFiles}
            disabled={disabled}
            className="grid h-8 w-8 flex-none place-items-center rounded-md border border-[#e5e8ed] bg-white text-[#5b6571] transition hover:bg-[#f5f7fa] hover:text-[#17191c] disabled:cursor-not-allowed disabled:opacity-45"
          />
          <span className="athena-composer-hint">
            CSV/XLSX maks 5 MB · Enter kirim · Shift + Enter baris baru
          </span>
        </div>
        <button
          type="button"
          aria-label="Kirim pesan"
          disabled={disabled || (!prompt.trim() && attachments.length === 0)}
          onClick={() => void submit()}
          className="athena-composer-send"
        >
          <ArrowUp className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
