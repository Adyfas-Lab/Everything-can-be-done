import { AsciiBackdrop } from "./AsciiBackdrop";
import { PromptBox } from "./PromptBox";

export function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-[#4285F4] pt-32 pb-20 sm:pt-40 sm:pb-24">
      <AsciiBackdrop variant="hero" />

      <div className="relative z-10 mx-auto max-w-5xl px-5 text-center sm:px-8">
        <h1 className="mx-auto max-w-4xl text-4xl font-semibold tracking-tight text-white sm:text-5xl lg:text-[58px] lg:leading-[1.1]">
          Satu Workspace untuk Memahami Bisnis Anda
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
          AI yang membantu memahami data bisnis, menemukan masalah, dan
          menyiapkan keputusan yang tetap dikendalikan manusia.
        </p>

        <div className="mt-10 sm:mt-12">
          <PromptBox idPrefix="hero" />
        </div>
      </div>
    </section>
  );
}
