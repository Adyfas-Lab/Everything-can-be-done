import { APP_NAME } from "@/lib/brand";
import { AsciiBackdrop } from "@/components/landing/AsciiBackdrop";
import { TelemetryStrip } from "./TelemetryStrip";

export function AboutHeroSection() {
  return (
    <section className="relative overflow-hidden bg-[#4285F4] pt-32 pb-16 sm:pt-40 sm:pb-24">
      <AsciiBackdrop variant="hero" />

      <div className="relative z-10 mx-auto max-w-240 px-5 sm:px-8">
        <div className="flex flex-col gap-6 text-left md:flex-row md:items-end md:justify-between md:gap-10">
          <h1 className="max-w-md text-2xl font-semibold tracking-tight text-white sm:text-3xl lg:text-[34px] lg:leading-[1.15]">
            Membangun Cara yang Lebih Cerdas untuk Memahami Bisnis
          </h1>

          <div className="max-w-sm space-y-2.5 text-sm leading-relaxed text-white/90 sm:text-[15px]">
            <p>Kami percaya setiap bisnis memiliki cerita di balik datanya.</p>
            <p className="text-white/75">
              {APP_NAME} membantu mengubah angka yang kompleks menjadi insight
              yang mudah dipahami dan keputusan yang dapat ditindaklanjuti.
            </p>
          </div>
        </div>

        <TelemetryStrip />
      </div>
    </section>
  );
}
