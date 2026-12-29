"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, FileUp } from "lucide-react";

const PLACEHOLDER_EXAMPLES = [
  "Calculate the break-even price of our top-selling product",
  "Why did profit drop this month?",
  "Reconcile incoming funds from marketplace sales",
  "Compare revenue across products this month",
];

type WelcomeComposerProps = {
  disabled?: boolean;
  onSubmit: (prompt: string) => void;
};

export function WelcomeComposer({
  disabled = false,
  onSubmit,
}: WelcomeComposerProps) {
  const [prompt, setPrompt] = useState("");
  const [focused, setFocused] = useState(false);
  const [exampleIndex, setExampleIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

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

  function submit() {
    const clean = prompt.trim();
    if (!clean || disabled) return;
    onSubmit(clean);
  }

  return (
    <div className="w-full rounded-[10px] border border-[#E5E7EB] bg-white p-4 text-left shadow-[0_8px_24px_rgba(0,0,0,0.06)] transition-colors duration-150 focus-within:border-[#0066FF]">
      <textarea
        ref={textareaRef}
        id="welcome-prompt"
        aria-label="Start a new conversation prompt"
        value={prompt}
        disabled={disabled}
        onChange={(event) => setPrompt(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
        }}
        placeholder={`Example: ${PLACEHOLDER_EXAMPLES[exampleIndex]}`}
        rows={3}
        className="w-full resize-none border-0 bg-transparent p-0 text-[14px] leading-relaxed text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-0 disabled:cursor-not-allowed disabled:opacity-60"
      />

      <div className="flex items-center justify-between gap-3 pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              if (!disabled) {
                onSubmit("Saya ingin mengunggah file CSV/XLSX untuk dianalisis.");
              }
            }}
            aria-label="Upload CSV or XLSX file"
            title="Start workspace to upload CSV/XLSX"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#E5E7EB] bg-white text-[#6B7280] transition-colors duration-150 ease-out hover:bg-[#F3F4F6] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <FileUp className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <span className="hidden truncate text-[12px] leading-4 font-medium text-[#6B7280] sm:inline">
            Enter to send · Shift + Enter for new line
          </span>
        </div>

        <button
          type="button"
          aria-label="Send message"
          disabled={disabled || !prompt.trim()}
          onClick={submit}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-[#0066FF] text-white transition-colors duration-150 ease-out hover:bg-[#0052CC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ArrowUp className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}