"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import type { PendingChatFile } from "@/lib/chat-attachments";
import {
  AttachmentChips,
  AttachmentTrigger,
  usePendingAttachments,
} from "@/components/Sidebar/ChatAttachments";

const EXAMPLE_INTERVAL_MS = 5000;
const PLACEHOLDER_EXAMPLES = [
  "Hitung margin tiap menu dan tandai yang rugi jika biaya bahan naik 15%.",
  "Bandingkan omzet tiga cabang dan buat grafik tren mingguan.",
  "Buat formulir stok masuk dan keluar, lalu tandai produk yang hampir habis.",
  "Dari CSV ini, cari produk yang paling banyak diretur dan hitung kerugiannya.",
  "Berapa porsi yang harus terjual agar laba bulanan mencapai Rp5 juta?",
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
  const hasPrompt = prompt.length > 0;
  const [submitError, setSubmitError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const {
    attachments,
    error: attachmentError,
    addFiles,
    removeAttachment,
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
    const el = textareaRef.current;
    if (!el || focused || hasPrompt || disabled) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let index = 0;
    let typing: number | undefined;
    function showExample() {
      if (!el) return;
      window.clearInterval(typing);
      const text = PLACEHOLDER_EXAMPLES[index];
      index = (index + 1) % PLACEHOLDER_EXAMPLES.length;
      let length = motion.matches ? text.length : 0;
      el.placeholder = "Contoh: " + text.slice(0, length);
      if (motion.matches) return;
      typing = window.setInterval(() => {
        el.placeholder = "Contoh: " + text.slice(0, ++length);
        if (length >= text.length) window.clearInterval(typing);
      }, 28);
    }
    showExample();
    const rotation = window.setInterval(showExample, EXAMPLE_INTERVAL_MS);
    return () => {
      window.clearInterval(typing);
      window.clearInterval(rotation);
    };
  }, [focused, hasPrompt, disabled]);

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
        placeholder={focused ? "Tulis pesan…" : "Contoh: "}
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
