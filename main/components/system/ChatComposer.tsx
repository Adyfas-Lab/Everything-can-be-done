"use client";

import { useEffect, useRef, useState } from "react";
import { SendArrowIcon } from "@/components/Sidebar/sidebar-icons";
import { PaperclipIcon } from "./system-icons";

type ChatComposerProps = {
  disabled?: boolean;
  error?: string | null;
  onSend: (message: string) => void | Promise<void>;
  onToggleUpload?: () => void;
  uploadOpen?: boolean;
};

export function ChatComposer({
  disabled = false,
  error = null,
  onSend,
  onToggleUpload,
  uploadOpen = false,
}: ChatComposerProps) {
  const [prompt, setPrompt] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const maxHeight = 140;
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [prompt]);

  function submit() {
    const clean = prompt.trim();
    if (!clean || disabled) return;
    setPrompt("");
    void onSend(clean);
  }

  return (
    <div className="flex-none border-t border-[#e5e8ed]/80 bg-white/80 p-3">
      {error && (
        <div
          role="alert"
          className="mb-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[10px] text-rose-700"
        >
          {error}
        </div>
      )}

      <div className="rounded-[13px] border border-[#e1e6ed] bg-white p-2.5 shadow-[0_3px_10px_rgba(20,30,45,0.04)]">
        <textarea
          ref={textareaRef}
          id="athena-chat-composer"
          value={prompt}
          disabled={disabled}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={
            disabled
              ? "Agen sedang memproses..."
              : "Tanya profit, rekonsiliasi, atau minta template kanvas..."
          }
          rows={1}
          className="max-h-[140px] min-h-[34px] w-full resize-none border-0 bg-transparent text-[11px] leading-relaxed text-[#17191c] placeholder-[#8c95a0] outline-none disabled:opacity-60"
        />

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {onToggleUpload && (
              <button
                type="button"
                onClick={onToggleUpload}
                className={`inline-flex items-center gap-1 rounded-[8px] border px-2 py-1 text-[10px] font-semibold transition ${
                  uploadOpen
                    ? "border-[#bfd4f8] bg-[#edf4ff] text-[#2868d7]"
                    : "border-[#e5e8ed] bg-[#f8fafc] text-[#5c6674] hover:bg-[#f0f4fa]"
                }`}
              >
                <PaperclipIcon className="h-3 w-3" />
                <span>Upload CSV/XLSX</span>
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={!prompt.trim() || disabled}
            onClick={submit}
            aria-label="Kirim pesan"
            className="grid h-[30px] w-[30px] place-items-center rounded-[9px] bg-[#4285f4] text-white transition hover:bg-[#2868d7] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <SendArrowIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
