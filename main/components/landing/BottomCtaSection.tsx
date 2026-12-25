import { AsciiBackdrop } from "./AsciiBackdrop";
import { PromptBox } from "./PromptBox";

export function BottomCtaSection() {
  return (
    <section className="relative overflow-hidden bg-[#4285F4] py-20 sm:py-24">
      <AsciiBackdrop variant="cta" />

      <div className="relative z-10 mx-auto max-w-4xl px-5 text-center sm:px-8">
        <h2 className="mx-auto max-w-xl text-3xl font-semibold tracking-tight text-white sm:text-4xl lg:text-[42px] lg:leading-[1.15]">
          Tunggu Apa Lagi?
          <br />
          Coba Sekarang
        </h2>

        <div className="mt-9 sm:mt-10">
          <PromptBox idPrefix="bottom-cta" />
        </div>
      </div>
    </section>
  );
}
