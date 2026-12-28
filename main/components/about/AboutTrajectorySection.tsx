import { APP_NAME } from "@/lib/brand";

interface MilestoneItem {
  year: string;
  title: string;
  description: string;
}

const MILESTONES: MilestoneItem[] = [
  {
    year: "2024",
    title: "Riset Awal di Jakarta",
    description:
      "Pengembangan awal mesin kalkulasi deterministik untuk pencatatan penjualan, HPP, dan rekonsiliasi arus kas UMKM.",
  },
  {
    year: "2025",
    title: "Template Kanvas & Analisis Otomatis",
    description:
      "Mendukung impor file CSV dan Excel secara instan lengkap dengan deteksi anomali harga serta ringkasan laba rugi.",
  },
  {
    year: "2026",
    title: `Peluncuran Workspace ${APP_NAME}`,
    description:
      "Menyatukan asisten AI, kanvas visual interaktif, dan riwayat audit transparan dalam satu workspace bisnis.",
  },
  {
    year: "Kini",
    title: "Standar Akurasi 99,9% untuk UMKM",
    description:
      "Terus bertumbuh mendampingi pelaku usaha memahami penjualan, biaya, dan laba secara cepat setiap hari.",
  },
];

export function AboutTrajectorySection() {
  return (
    <section id="perjalanan" className="scroll-mt-24 py-20 sm:py-28">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-12 px-5 sm:px-8 lg:grid-cols-[360px_1fr] lg:gap-14">
        <div>
          <h2 className="text-3xl font-semibold tracking-tight text-[#111111] sm:text-[34px]">
            Didukung oleh Keyakinan
          </h2>
          <p className="mt-4 text-xs leading-relaxed text-neutral-500 sm:text-sm">
            Didukung mitra ekosistem dan praktisi bisnis yang berbagi standar
            yang sama terhadap kejelasan data dan kecepatan operasional.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-neutral-200 pt-5 text-[#111111]">
            <span className="font-mono text-xs font-semibold tracking-widest uppercase">
              Nusantara
            </span>
            <span className="text-sm font-semibold tracking-tight">
              KaryaLabs
            </span>
            <span className="text-sm font-semibold tracking-tight">
              umbiz.id
            </span>
          </div>
        </div>

        <div className="divide-y divide-neutral-200 border-t border-neutral-200">
          {MILESTONES.map((milestone) => (
            <div
              key={milestone.title}
              className="grid grid-cols-[76px_1fr] items-baseline gap-5 py-5 sm:grid-cols-[88px_1fr]"
            >
              <span className="font-mono text-xs font-medium text-neutral-400 tabular-nums">
                {milestone.year}
              </span>
              <div>
                <h3 className="text-[15px] font-semibold text-[#111111]">
                  {milestone.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-500 sm:text-[13px]">
                  {milestone.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
