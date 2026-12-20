"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";

const PLACEHOLDER_EXAMPLES = [
  "Kenapa laba bulan ini turun?",
  "Rekonsiliasi dana masuk dari penjualan",
  "Hitung harga impas produk terlaris",
  "Bandingkan omzet tiap produk bulan ini",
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
    <div className="athena-composer">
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
            submit();
          }
        }}
        placeholder={`Contoh: ${PLACEHOLDER_EXAMPLES[exampleIndex]}`}
        rows={2}
        className="athena-composer-input"
      />

      <div className="athena-composer-footer">
        <span className="athena-composer-hint">
          Enter untuk kirim · Shift + Enter baris baru
        </span>
        <button
          type="button"
          aria-label="Kirim pesan"
          disabled={disabled || !prompt.trim()}
          onClick={submit}
          className="athena-composer-send"
        >
          <ArrowUp className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
