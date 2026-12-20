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
    <div className="rounded-[12px] border border-[#bfd4f8] bg-[#f4f8ff] p-3">
      <div className="text-[9px] font-extrabold tracking-[0.08em] text-[#2868d7] uppercase">
        Klarifikasi Diperlukan
      </div>
      <p className="mt-1 text-[11px] font-bold text-[#1d2530]">
        {question.pertanyaan || "Mohon lengkapi informasi berikut:"}
      </p>
      {question.alasan && (
        <p className="mt-0.5 text-[10px] text-[#5c6878]">{question.alasan}</p>
      )}

      {choices.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {choices.map((choice) => (
            <button
              key={choice}
              type="button"
              disabled={disabled}
              onClick={() => onAnswer(choice)}
              className="rounded-lg border border-[#c9dbf8] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#2868d7] transition hover:bg-[#4285f4] hover:text-white disabled:opacity-50"
            >
              {choice}
            </button>
          ))}
        </div>
      )}

      <div className="mt-2.5 flex items-center gap-1.5">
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
          className="min-w-0 flex-1 rounded-lg border border-[#d4e0f2] bg-white px-2.5 py-1 text-[11px] text-[#1d2530] outline-none focus:border-[#4285f4]"
        />
        <button
          type="button"
          disabled={disabled || !customInput.trim()}
          onClick={() => {
            if (!customInput.trim()) return;
            void onAnswer(customInput.trim());
            setCustomInput("");
          }}
          className="rounded-lg bg-[#4285f4] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#2868d7] disabled:opacity-45"
        >
          Kirim
        </button>
      </div>
    </div>
  );
}
