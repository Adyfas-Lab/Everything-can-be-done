import { APP_NAME } from "@/lib/brand";

export function AboutMissionSection() {
  return (
    <section className="py-20 sm:py-24">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-10 px-5 sm:px-8 lg:grid-cols-[360px_1fr] lg:gap-14">
        <div className="lg:sticky lg:top-24">
          <h2 className="text-3xl font-semibold tracking-tight text-[#111111] sm:text-[34px]">
            Mengapa Kami Membangun {APP_NAME}
          </h2>
        </div>

        <div className="flex flex-col gap-6 border-t border-neutral-200 pt-7">
          <p className="text-lg leading-relaxed font-medium text-[#111111] sm:text-xl">
            Catatan penjualan dan arus kas adalah sistem operasi setiap usaha,
            namun banyak pelaku UMKM masih mengolahnya lewat file terpisah dan
            hitungan manual yang rawan keliru.
          </p>
          <p className="text-sm leading-relaxed text-neutral-500 sm:text-[15px]">
            {APP_NAME} berangkat dari pengamatan sederhana: pemilik usaha tidak
            butuh sekadar chat AI biasa. Mereka membutuhkan workspace terpadu
            yang memahami transaksi nyata, menghitung HPP serta rekonsiliasi dana
            secara deterministik, dan menyorot kebocoran margin sebelum merugikan
            usaha.
          </p>
          <p className="text-sm leading-relaxed text-neutral-500 sm:text-[15px]">
            Kini, pedagang ritel, kedai kopi, kuliner, hingga toko online dapat
            mengandalkan {APP_NAME} untuk mengubah catatan harian atau file
            Excel/CSV menjadi laporan bisnis yang rapi dan siap pakai dalam
            hitungan detik.
          </p>
        </div>
      </div>
    </section>
  );
}
