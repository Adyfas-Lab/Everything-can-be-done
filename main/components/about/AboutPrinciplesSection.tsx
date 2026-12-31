import { APP_NAME } from "@/lib/brand";
import { ScrollReveal } from "@/components/landing/ScrollReveal";

interface PrincipleItem {
  number: string;
  title: string;
  description: string;
}

const PRINCIPLES: PrincipleItem[] = [
  {
    number: "01",
    title: "Perhitungan dari data usaha",
    description: `${APP_NAME} menjalankan perhitungan dari data yang tersedia. Misalnya, laba kotor per produk bisa dihitung dari harga jual dan biaya produk.`,
  },
  {
    number: "02",
    title: "Hasil yang bisa kamu periksa",
    description: `${APP_NAME} dapat menampilkan hasil analisis dalam tabel dan grafik di kanvas, supaya kamu bisa membandingkan angka antarproduk atau antarperiode.`,
  },
  {
    number: "03",
    title: "Akses sesuai akun",
    description: `${APP_NAME} memeriksa apakah akunmu punya akses ke workspace sebelum memuat percakapan dan data analisis di dalamnya.`,
  },
  {
    number: "04",
    title: "Persetujuan sebelum menghapus",
    description: `Saat kamu meminta ${APP_NAME} menghapus kanvas, ${APP_NAME} menampilkan kanvas yang akan dihapus dan menunggu persetujuanmu.`,
  },
];

export function AboutPrinciplesSection() {
  return (
    <section className="pb-20 sm:pb-28">
      <ScrollReveal className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="max-w-xl">
          <h2 className="text-3xl font-semibold tracking-tight text-[#111111] sm:text-4xl">
            Cara {APP_NAME} Bekerja dengan Data Usahamu
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 border-t border-l border-neutral-200 md:grid-cols-2 lg:grid-cols-4">
          {PRINCIPLES.map((item) => (
            <article
              key={item.number}
              className="flex flex-col justify-between gap-7 border-r border-b border-neutral-200 bg-white p-6 transition-colors duration-200 hover:bg-[#F8FAFF]"
            >
              <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-neutral-600"
                />
                <span className="font-mono text-[11px] font-medium text-neutral-400">
                  {item.number}
                </span>
              </div>

              <div>
                <h3 className="text-[15px] font-semibold text-[#111111]">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-xs leading-relaxed text-neutral-500 sm:text-[13px]">
                  {item.description}
                </p>
              </div>
            </article>
          ))}
        </div>
      </ScrollReveal>
    </section>
  );
}
