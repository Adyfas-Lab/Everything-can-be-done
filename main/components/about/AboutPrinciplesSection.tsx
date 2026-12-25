interface PrincipleItem {
  number: string;
  title: string;
  description: string;
}

const PRINCIPLES: PrincipleItem[] = [
  {
    number: "01",
    title: "Presisi Angka Utama",
    description:
      "Setiap omzet, HPP, dan laba bersih dihitung dengan mesin kalkulasi deterministik — bukan sekadar tebakan probabilistik.",
  },
  {
    number: "02",
    title: "Penalaran Transparan",
    description:
      "Setiap temuan selisih dana, penurunan margin, atau saran tindakan dijelaskan dengan bahasa sederhana yang mudah dicek ulang.",
  },
  {
    number: "03",
    title: "Privasi & Keamanan Data",
    description:
      "Data penjualan usaha tidak pernah dipakai melatih model publik. Isolasi ruang kerja dan riwayat audit dibangun sejak awal.",
  },
  {
    number: "04",
    title: "Dirancang untuk Pelaku Usaha",
    description:
      "Pemilik usaha tetap memegang kendali penuh atas setiap keputusan, sementara sistem mempercepat pekerjaan operasional harian.",
  },
];

export function AboutPrinciplesSection() {
  return (
    <section className="pb-20 sm:pb-28">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="max-w-xl">
          <h2 className="text-3xl font-semibold tracking-tight text-[#111111] sm:text-4xl">
            Cara Kami Merancang Kecerdasan
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 border-t border-l border-neutral-200 md:grid-cols-2 lg:grid-cols-4">
          {PRINCIPLES.map((item) => (
            <article
              key={item.number}
              className="flex flex-col justify-between gap-7 border-r border-b border-neutral-200 bg-white p-6"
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
      </div>
    </section>
  );
}
