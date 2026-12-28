"use client";

import { useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";

interface PromptBoxProps {
  idPrefix: string;
}

export function PromptBox({ idPrefix }: PromptBoxProps) {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");

  const navigateToWorkspace = () => {
    const trimmed = prompt.trim();
    if (trimmed) {
      const params = new URLSearchParams({ prompt: trimmed });
      router.push(`/workspace?${params.toString()}`);
      return;
    }
    router.push("/workspace");
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    navigateToWorkspace();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      navigateToWorkspace();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="relative mx-auto w-full max-w-[660px] rounded-2xl border border-[#E5E8ED] bg-white p-4 text-left shadow-[0_20px_54px_rgba(15,23,42,0.16)] sm:p-5"
    >
      <label htmlFor={`${idPrefix}-prompt`} className="sr-only">
        Catatan penjualan atau pertanyaan bisnis
      </label>
      <textarea
        id={`${idPrefix}-prompt`}
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
        onKeyDown={handleKeyDown}
        rows={3}
        placeholder="Tulis penjualan hari ini atau tanya hitungan laba rugi usahamu..."
        className="min-h-[88px] w-full resize-none bg-transparent text-sm leading-relaxed text-[#17191C] placeholder:text-[#8C95A0] focus:outline-none sm:text-[15px]"
      />

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#F0F2F5] pt-3">
        <button
          type="button"
          onClick={navigateToWorkspace}
          aria-label="Tambah lampiran atau mulai baru"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E8ED] bg-white/50 text-[#5B6571] shadow-2xs transition-colors hover:border-[#D2DBE8] hover:bg-[#F5F7FA] hover:text-[#17191C]"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
        </button>

        <button
          type="submit"
          className="rounded-full bg-[#4285F4] px-5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#2868D7] sm:text-[13px]"
        >
          Submit
        </button>
      </div>
    </form>
  );
}
