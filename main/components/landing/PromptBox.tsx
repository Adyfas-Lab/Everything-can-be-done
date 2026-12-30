"use client";

import { useRouter } from "next/navigation";
import { WelcomeComposer } from "@/components/Welcome/WelcomeComposer";

interface PromptBoxProps {
  idPrefix: string;
  lightHint?: boolean;
}

export function PromptBox({ idPrefix, lightHint = false }: PromptBoxProps) {
  const router = useRouter();

  return (
    <div className="mx-auto w-full max-w-[700px]">
      <WelcomeComposer
        inputId={`${idPrefix}-prompt`}
        textOnly
        onSubmit={(prompt) => {
          const params = new URLSearchParams({ prompt: prompt.slice(0, 1000) });
          router.push(`/workspace?${params.toString()}`);
        }}
      />
      <p
        className={`mt-3 text-center text-xs leading-relaxed ${lightHint ? "text-white" : "text-black"}`}
      >
        Anda akan diarahkan untuk masuk atau mendaftar gratis terlebih dahulu.
        Prompt yang ditulis tetap tersimpan.
      </p>
    </div>
  );
}
