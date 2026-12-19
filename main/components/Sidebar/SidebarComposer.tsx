"use client";

import { useEffect, useRef } from "react";
import { SendArrowIcon } from "./sidebar-icons";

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
    <div className="flex-none bg-white/70 p-3">
      <div className="rounded-[13px] border border-[#e1e6ed] bg-white p-3 shadow-[0_3px_10px_rgba(20,30,45,0.04)]">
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
          className="max-h-[160px] min-h-[36px] w-full resize-none overflow-y-hidden bg-transparent text-[11px] leading-relaxed text-[#17191c] placeholder-[#8c95a0] outline-none border-0"
        />

        <div className="mt-1.5 flex items-center justify-end">
          <button
            type="button"
            disabled={!prompt.trim()}
            onClick={onSend}
            aria-label="Kirim pesan"
            className="grid h-[31px] w-[31px] place-items-center rounded-[9px] bg-[#4285f4] text-white transition hover:bg-[#2868d7] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <SendArrowIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
