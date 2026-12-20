"use client";

import { useEffect, useRef } from "react";
import { ArrowUp } from "lucide-react";

type SidebarComposerProps = {
  prompt: string;
  onPromptChange: (value: string) => void;
  onSend: () => void;
};

export function SidebarComposer({
  prompt,
  onPromptChange,
  onSend,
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
    <div className="flex-none border-t border-line bg-surface p-3">
      <div className="rounded-xl border border-line bg-surface p-3 transition-colors focus-within:border-line-strong">
        <textarea
          ref={textareaRef}
          id="sidebar-prompt"
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder="Tulis pesan..."
          rows={1}
          className="max-h-[160px] min-h-[36px] w-full resize-none overflow-y-hidden border-0 bg-transparent text-[13px] leading-relaxed text-ink placeholder:text-ink-muted outline-none"
        />

        <div className="mt-1.5 flex items-center justify-end">
          <button
            type="button"
            disabled={!prompt.trim()}
            onClick={onSend}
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
