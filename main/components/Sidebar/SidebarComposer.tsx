"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import type { PendingChatFile } from "@/lib/chat-attachments";
import { insertAtSelection } from "@/lib/voice/insert-text";
import { VoiceMicButton } from "@/components/voice/VoiceMicButton";
import { VoiceWaveform } from "@/components/voice/VoiceWaveform";
import { formatVoiceDuration } from "@/components/voice/voice-messages";
import { useVoiceRecorder } from "@/components/voice/useVoiceRecorder";
import {
  AttachmentChips,
  AttachmentTrigger,
  usePendingAttachments,
} from "./ChatAttachments";

type SidebarComposerProps = {
  onSend: (prompt: string, files: PendingChatFile[]) => void;
  uploadId?: string;
  usageLabel?: string;
  usageTitle?: string;
  disabled?: boolean;
  disabledReason?: string;
};

export function SidebarComposer({
  onSend,
  uploadId,
  usageLabel,
  usageTitle,
  disabled = false,
  disabledReason,
}: SidebarComposerProps) {
  const [prompt, setPrompt] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const attachmentErrorId = useId();
  const voiceErrorId = useId();
  const {
    attachments,
    error: attachmentError,
    addFiles,
    removeAttachment,
    clearAttachments,
  } = usePendingAttachments();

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

  const describedBy =
    [
      attachmentError ? attachmentErrorId : null,
      voice.message ? voiceErrorId : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <form
      className="flex-none bg-white/70 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-3 focus-within:border-[#0066FF]">
        <label htmlFor="sidebar-prompt" className="sr-only">
          Pesan untuk Athena
        </label>
        <AttachmentChips
          attachments={attachments}
          disabled={disabled}
          onRemove={removeAttachment}
        />
        <textarea
          ref={textareaRef}
          id="sidebar-prompt"
          value={prompt}
          disabled={disabled}
          aria-describedby={describedBy}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (!disabled) submit();
            }
          }}
          placeholder={disabledReason ?? "Tulis pesan..."}
          rows={1}
          className="max-h-[160px] min-h-[54px] w-full resize-none overflow-y-hidden border-0 bg-transparent text-[13px] leading-relaxed text-[#17191c] placeholder-[#5f6874] outline-none disabled:cursor-not-allowed disabled:opacity-60"
        />

        {attachmentError && (
          <p
            id={attachmentErrorId}
            role="alert"
            className="mt-1 text-xs font-medium text-[#be123c]"
          >
            {attachmentError}
          </p>
        )}

        {voice.message && (
          <p
            id={voiceErrorId}
            role="alert"
            className="mt-1 text-xs font-medium text-[#be123c]"
          >
            {voice.message}
          </p>
        )}

        <div className="mt-1.5 flex items-center gap-2">
          <AttachmentTrigger
            id={uploadId}
            onFiles={addFiles}
            disabled={disabled}
          />
          {voice.status === "recording" ? (
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <VoiceWaveform analyser={voice.analyser} active bars={7} />
              <span className="truncate text-[11px] text-ink-secondary tabular-nums">
                Merekam… {formatVoiceDuration(voice.elapsedMs)}
              </span>
            </div>
          ) : voice.status === "transcribing" ? (
            <span className="min-w-0 flex-1 truncate text-[11px] text-ink-muted">
              Mengubah suara menjadi teks…
            </span>
          ) : usageLabel ? (
            <span
              title={usageTitle ?? usageLabel}
              className="min-w-0 flex-1 truncate text-right text-xs text-ink-secondary tabular-nums"
            >
              {usageLabel}
            </span>
          ) : (
            <div className="flex-1" />
          )}
          <div className="flex flex-none items-center gap-1.5">
            <VoiceMicButton
              status={voice.status}
              unavailable={voice.unavailable}
              disabled={disabled}
              supported={voice.supported}
              onClick={handleMicClick}
              size="sm"
              radius="md"
              className="max-md:min-h-11 max-md:min-w-11"
            />
            <button
              type="submit"
              disabled={disabled || (!prompt.trim() && attachments.length === 0)}
              aria-label="Kirim pesan"
              className="grid h-7 w-7 min-h-6 min-w-6 shrink-0 place-items-center rounded-md bg-[#0066FF] text-white transition hover:bg-[#1f56b8] disabled:cursor-not-allowed disabled:opacity-45 max-md:min-h-11 max-md:min-w-11"
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
