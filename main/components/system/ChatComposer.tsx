"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Paperclip } from "lucide-react";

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
    <div className="flex-none border-t border-line bg-surface p-3">
      {error && (
        <div
          role="alert"
          className="mb-2 rounded-lg border border-danger/20 bg-danger-soft px-2.5 py-1.5 text-xs text-danger"
        >
          {error}
        </div>
      )}

      <div className="rounded-xl border border-line bg-surface p-3 transition-colors focus-within:border-line-strong">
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
          className="max-h-[140px] min-h-[34px] w-full resize-none border-0 bg-transparent text-[13px] leading-relaxed text-ink placeholder:text-ink-muted outline-none disabled:opacity-60"
        />

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {onToggleUpload && (
              <button
                type="button"
                aria-pressed={uploadOpen}
                onClick={onToggleUpload}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                  uploadOpen
                    ? "border-accent/30 bg-accent-soft text-accent-hover"
                    : "border-line bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink"
                }`}
              >
                <Paperclip
                  className="h-4 w-4"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span>Unggah CSV/XLSX</span>
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={!prompt.trim() || disabled}
            onClick={submit}
            aria-label="Kirim pesan"
            className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowUp className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
