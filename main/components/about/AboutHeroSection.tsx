import { APP_NAME } from "@/lib/brand";
import { AsciiBackdrop } from "@/components/landing/AsciiBackdrop";

interface TelemetryItem {
  value: string;
  label: string;
}

const TELEMETRY_ITEMS: TelemetryItem[] = [
  { value: "2024", label: "Didirikan di Jakarta" },
  { value: "50+", label: "Kategori Usaha UMKM" },
  { value: "1.4Jt+", label: "Transaksi Terverifikasi" },
  { value: "99.9%", label: "Akurasi Kalkulasi" },
];

export function AboutHeroSection() {
  return (
    <section className="relative overflow-hidden bg-[#4285F4] pt-32 pb-16 sm:pt-40 sm:pb-24">
      <AsciiBackdrop variant="hero" />

      <div className="relative z-10 mx-auto max-w-[960px] px-5 sm:px-8">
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

        <div className="mt-20 grid grid-cols-2 divide-y divide-[#2A2D28] overflow-hidden rounded-2xl border border-[#2A2D28] bg-[#141513] text-left shadow-[0_20px_54px_rgba(15,23,42,0.28)] sm:mt-28 md:grid-cols-4 md:divide-x md:divide-y-0">
          {TELEMETRY_ITEMS.map((item) => (
            <div key={item.label} className="p-6 sm:p-7">
              <p className="text-2xl font-semibold tracking-tight text-white tabular-nums sm:text-[32px]">
                {item.value}
              </p>
              <p className="mt-1.5 text-xs font-medium text-[#9EA39A]">
                {item.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
