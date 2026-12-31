import { APP_NAME } from "@/lib/brand";
import { AsciiBackdrop } from "./AsciiBackdrop";
import { PromptBox } from "./PromptBox";

export function BottomCtaSection() {
  return (
    <section className="relative overflow-hidden bg-[#4285F4] py-20 sm:py-24">
      <AsciiBackdrop variant="cta" />

      <div className="relative z-10 mx-auto max-w-5xl px-5 text-left sm:px-8 sm:text-center">
        <h2 className="max-w-2xl text-3xl font-semibold tracking-tight text-white sm:mx-auto sm:text-4xl lg:text-[42px] lg:leading-[1.15]">
          Tunggu Apa Lagi?
          <br />
          Coba Sekarang
        </h2>
        <p className="mt-4 max-w-lg text-sm leading-relaxed text-white/85 sm:mx-auto sm:text-base">
          Mulai catat penjualan, hitung laba, dan pahami bisnis Anda bersama{" "}
          {APP_NAME}.
        </p>

        <div className="mt-9 sm:mt-10">
          <PromptBox idPrefix="bottom-cta" lightHint />
        </div>
      </div>
    </section>
  );
}
