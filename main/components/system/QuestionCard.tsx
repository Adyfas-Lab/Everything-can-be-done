"use client";

import { useState } from "react";

export type QuestionInterruptData = {
  question_id?: string;
  pertanyaan?: string;
  pilihan?: string[];
  field?: string;
  alasan?: string;
};

type QuestionCardProps = {
  question: QuestionInterruptData;
  disabled?: boolean;
  onAnswer: (answer: string) => void | Promise<void>;
};

export function QuestionCard({
  question,
  disabled = false,
  onAnswer,
}: QuestionCardProps) {
  const [customInput, setCustomInput] = useState("");
  const choices = Array.isArray(question.pilihan) ? question.pilihan : [];

  return (
    <div className="rounded-xl border border-accent/25 bg-accent-soft p-3">
      <div className="text-xs font-medium text-accent-hover">
        Klarifikasi diperlukan
      </div>
      <p className="mt-1 text-[13px] leading-snug font-medium text-ink">
        {question.pertanyaan || "Mohon lengkapi informasi berikut:"}
      </p>
      {question.alasan && (
        <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
          {question.alasan}
        </p>
      )}

      {choices.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {choices.map((choice) => (
            <button
              key={choice}
              type="button"
              disabled={disabled}
              onClick={() => onAnswer(choice)}
              className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent/40 hover:bg-surface-warm disabled:opacity-50"
            >
              {choice}
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center gap-1.5">
        <input
          type="text"
          value={customInput}
          disabled={disabled}
          onChange={(e) => setCustomInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && customInput.trim()) {
              e.preventDefault();
              void onAnswer(customInput.trim());
              setCustomInput("");
            }
          }}
          placeholder="Atau tulis jawaban..."
          className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-ink placeholder:text-ink-muted outline-none focus:border-accent focus:ring-2 focus:ring-accent/15"
        />
        <button
          type="button"
          disabled={disabled || !customInput.trim()}
          onClick={() => {
            if (!customInput.trim()) return;
            void onAnswer(customInput.trim());
            setCustomInput("");
          }}
          className="h-8 rounded-lg bg-accent px-3 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-40"
        >
          Kirim
        </button>
      </div>
    </div>
  );
}
