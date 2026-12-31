import { APP_NAME } from "@/lib/brand";
import { ScrollReveal } from "@/components/landing/ScrollReveal";

export function AboutMissionSection() {
  return (
    <section className="py-20 sm:py-24">
      <ScrollReveal className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-10 px-5 sm:px-8 lg:grid-cols-[360px_1fr] lg:gap-14">
        <div className="lg:sticky lg:top-24">
          <h2 className="text-3xl font-semibold tracking-tight text-[#111111] sm:text-[34px]">
            Apa yang Bisa Kamu Lakukan dengan {APP_NAME}?
          </h2>
        </div>

        <div className="flex flex-col gap-6 border-t border-neutral-200 pt-7">
          <p className="text-lg leading-relaxed font-medium text-[#111111] sm:text-xl">
            {APP_NAME} membantu kamu menganalisis data usaha dalam satu workspace.
            Mulai dengan pertanyaan seperti “Menu mana yang labanya paling besar?”
            Kamu bisa mengetik catatan langsung atau mengunggah file CSV dan Excel.
          </p>
          <p className="text-sm leading-relaxed text-neutral-500 sm:text-[15px]">
            Dari data yang tersedia, {APP_NAME} bisa menghitung omzet, laba kotor,
            dan margin per produk, lalu menyajikan hasilnya dalam tabel atau grafik
            di kanvas. Kalau ada informasi yang kurang, seperti harga jual atau
            biaya per porsi, {APP_NAME} bisa meminta kamu melengkapinya.
          </p>
          <p className="text-sm leading-relaxed text-neutral-500 sm:text-[15px]">
            Kalau analisisnya ingin kamu pakai rutin, minta {APP_NAME} menyiapkan
            formulir yang terhubung ke data. Setiap kali kamu menyimpan catatan
            baru lewat formulir, tabel dan grafik yang terhubung ikut diperbarui.
          </p>
        </div>
      </ScrollReveal>
    </section>
  );
}
