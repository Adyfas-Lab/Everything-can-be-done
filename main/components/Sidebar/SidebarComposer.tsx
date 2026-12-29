"use client";

import { useEffect, useRef } from "react";
import { ArrowUp, FileUp } from "lucide-react";

type SidebarComposerProps = {
  prompt: string;
  onPromptChange: (value: string) => void;
  onSend: () => void;
  disabled?: boolean;
  disabledReason?: string;
  runsLabel?: string;
  uploadOpen?: boolean;
  onToggleUpload?: () => void;
};

export function SidebarComposer({
  prompt,
  onPromptChange,
  onSend,
  disabled = false,
  disabledReason,
  runsLabel,
  uploadOpen = false,
  onToggleUpload,
}: SidebarComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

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

  return (
    <div className="mt-auto flex flex-none flex-col gap-2 bg-white p-3">
      <div className="flex flex-col gap-2 rounded-[8px] border border-[#E5E7EB] bg-white p-3 transition-colors duration-150 focus-within:border-[#0066FF]">
        <label htmlFor="sidebar-prompt" className="sr-only">
          Write a message
        </label>
        <textarea
          ref={textareaRef}
          id="sidebar-prompt"
          value={prompt}
          disabled={disabled}
          onChange={(e) => onPromptChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (!disabled) onSend();
            }
          }}
          placeholder={disabledReason ?? "Write a message..."}
          rows={3}
          className="max-h-[160px] min-h-[54px] w-full resize-none overflow-y-hidden border-0 bg-transparent p-0 text-[13px] leading-[18px] text-[#111827] placeholder:text-[#9CA3AF] outline-none focus:ring-0 disabled:cursor-not-allowed disabled:opacity-60"
        />

        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2">
            {onToggleUpload && (
              <button
                id="sidebar-upload-toggle"
                type="button"
                aria-expanded={uploadOpen}
                aria-label="Upload CSV or XLSX file"
                title="Upload CSV/XLSX"
                onClick={onToggleUpload}
                className={`inline-flex h-7 w-7 items-center justify-center rounded-[6px] border transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF] ${
                  uploadOpen
                    ? "border-[#0066FF] bg-[#EFF6FF] text-[#0066FF]"
                    : "border-[#E5E7EB] bg-white text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                }`}
              >
                <FileUp className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {runsLabel && (
              <span className="text-[12px] leading-4 font-medium text-[#6B7280] tabular-nums">
                {runsLabel}
              </span>
            )}
            <button
              type="button"
              disabled={disabled || !prompt.trim()}
              onClick={onSend}
              aria-label="Send message"
              className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-[#0066FF] text-white transition-colors duration-150 ease-out hover:bg-[#0052CC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ArrowUp className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}