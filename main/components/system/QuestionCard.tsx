"use client";

import { useState } from "react";

export type QuestionOption = {
  label: string;
  value?: unknown;
  recommended?: boolean;
};

export type QuestionInterruptData = {
  decision_id?: string;
  question_id?: string;
  kind?: string;
  question?: string;
  reason?: string;
  options?: QuestionOption[];
  impact?: { summary?: string; diff?: unknown };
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
  const choices = Array.isArray(question.options)
    ? question.options
    : Array.isArray(question.pilihan)
      ? question.pilihan.map((label): QuestionOption => ({ label }))
      : [];
  const text = question.question || question.pertanyaan;
  const reason = question.reason || question.alasan;

  return (
    <div className="space-y-1 py-2 wrap-anywhere">
      <div className="text-xs font-medium text-ink-secondary">
        Klarifikasi diperlukan
      </div>
      <p className="mt-1 text-[13px] leading-snug font-medium text-ink">
        {text || "Mohon lengkapi informasi berikut:"}
      </p>
      {reason && (
        <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
          {reason}
        </p>
      )}
      {question.impact?.summary && (
        <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
          Dampak: {question.impact.summary}
        </p>
      )}

      {choices.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {choices.map((choice) => (
            <button
              key={choice.label}
              type="button"
              disabled={disabled}
              onClick={() =>
                onAnswer(
                  question.decision_id?.startsWith("source:")
                    ? String(choice.value)
                    : choice.label,
                )
              }
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors hover:border-accent/40 hover:bg-surface-warm disabled:opacity-50 ${
                choice.recommended
                  ? "border-accent/50 bg-surface text-accent-hover"
                  : "border-line bg-surface text-ink"
              }`}
            >
              {choice.label}
            </button>
          ))}
        </div>
      )}

      {!question.decision_id?.startsWith("records:") &&
        !question.decision_id?.startsWith("source:") && (
          <form
            className="mt-3 flex items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (disabled || !customInput.trim()) return;
              void onAnswer(customInput.trim());
              setCustomInput("");
            }}
          >
            <input
              type="text"
              aria-label="Jawaban klarifikasi"
              value={customInput}
              disabled={disabled}
              onChange={(e) => setCustomInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.key === "Enter" && customInput.trim()) {
                  e.preventDefault();
                  void onAnswer(customInput.trim());
                  setCustomInput("");
                }
              }}
              placeholder="Atau tulis jawaban..."
              className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-ink placeholder:text-ink-muted focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-hover"
            />
            <button
              type="submit"
              disabled={disabled || !customInput.trim()}
              className="h-8 rounded-lg bg-accent-hover px-3 text-xs font-medium text-white transition-colors hover:bg-accent-strong disabled:opacity-40"
            >
              Kirim
            </button>
          </form>
        )}
    </div>
  );
}
