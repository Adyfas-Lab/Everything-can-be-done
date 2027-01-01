"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Paperclip } from "lucide-react";
import { insertAtSelection } from "@/lib/voice/insert-text";
import { VoiceMicButton } from "@/components/voice/VoiceMicButton";
import { VoiceWaveform } from "@/components/voice/VoiceWaveform";
import { formatVoiceDuration } from "@/components/voice/voice-messages";
import { useVoiceRecorder } from "@/components/voice/useVoiceRecorder";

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

  const voice = useVoiceRecorder({
    disabled,
    onTranscript: (text) => {
      const el = textareaRef.current;
      const start = el?.selectionStart ?? prompt.length;
      const end = el?.selectionEnd ?? prompt.length;
      const { value, caret } = insertAtSelection(prompt, start, end, text);
      setPrompt(value);
      requestAnimationFrame(() => {
        el?.focus();
        el?.setSelectionRange(caret, caret);
      });
    },
  });

  function handleMicClick() {
    if (voice.status === "recording") {
      voice.stop();
    } else if (voice.status === "idle") {
      void voice.start();
    }
  }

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

      {voice.message && (
        <div
          role="alert"
          className="mb-2 rounded-lg border border-danger/20 bg-danger-soft px-2.5 py-1.5 text-xs text-danger"
        >
          {voice.message}
        </div>
      )}

      <form
        className="rounded-xl border border-line bg-surface p-3 transition-colors focus-within:border-line-strong"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label htmlFor="athena-chat-composer" className="sr-only">
          Pesan untuk Athena
        </label>
        <textarea
          ref={textareaRef}
          id="athena-chat-composer"
          value={prompt}
          disabled={disabled}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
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
          <div className="flex min-w-0 items-center gap-1.5">
            {voice.status === "recording" ? (
              <>
                <VoiceWaveform analyser={voice.analyser} active bars={9} />
                <span className="truncate text-xs text-ink-secondary tabular-nums">
                  Merekam… {formatVoiceDuration(voice.elapsedMs)}
                </span>
              </>
            ) : voice.status === "transcribing" ? (
              <span className="truncate text-xs text-ink-muted">
                Mengubah suara menjadi teks…
              </span>
            ) : onToggleUpload ? (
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
            ) : null}
          </div>

          <div className="flex flex-none items-center gap-1.5">
            <VoiceMicButton
              status={voice.status}
              unavailable={voice.unavailable}
              disabled={disabled}
              supported={voice.supported}
              onClick={handleMicClick}
            />
            <button
              type="submit"
              disabled={!prompt.trim() || disabled}
              aria-label="Kirim pesan"
              className="grid h-8 w-8 place-items-center rounded-lg bg-accent-hover text-white transition-colors hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowUp className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
