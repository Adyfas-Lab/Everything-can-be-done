import { APP_NAME } from "@/lib/brand";
import { IsometricLayersDiagram } from "./IsometricLayersDiagram";

interface WorkflowStep {
  number: string;
  title: string;
  description: string;
}

const LEFT_STEPS: WorkflowStep[] = [
  {
    number: "01",
    title: "Pahami catatan dan data jualanmu.",
    description:
      "Cukup ketik rekap harian, unggah file Excel atau CSV, maupun catatan transaksi. Sistem langsung mengenali produk, jumlah terjual, dan nominalnya.",
  },
  {
    number: "03",
    title: "Analisis margin dan pantau stok.",
    description:
      "Deteksi produk paling laris, margin keuntungan yang menipis, serta bahan atau barang yang perlu segera diisi ulang sebelum kehabisan.",
  },
];

const RIGHT_STEPS: WorkflowStep[] = [
  {
    number: "02",
    title: "Hitung omzet dan HPP otomatis.",
    description:
      "Setiap angka omzet kotor, harga pokok penjualan, potongan biaya, dan laba bersih dihitung secara deterministik agar bebas salah rumus.",
  },
  {
    number: "04",
    title: "Susun laporan keuangan siap pakai.",
    description:
      "Hasilkan ringkasan laba rugi harian hingga bulanan yang rapi, transparan, dan mudah dibaca untuk mengambil keputusan bisnis lebih cepat.",
  },
];

function StepCard({ step }: { step: WorkflowStep }) {
  return (
    <div className="pt-4">
      <div className="mb-3 flex items-center justify-between border-t border-dashed border-neutral-300 pt-3">
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 rounded-full bg-neutral-700"
        />
        <span className="font-mono text-[11px] font-medium text-neutral-400">
          {step.number}
        </span>
      </div>
      <h3 className="text-sm font-semibold text-[#111111] sm:text-[15px]">
        {step.title}
      </h3>
      <p className="mt-2 text-xs leading-relaxed text-neutral-500 sm:text-[13px]">
        {step.description}
      </p>
    </div>
  );
}

export function HowItWorksSection() {
  return (
    <section id="cara-kerja" className="scroll-mt-24 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-semibold tracking-tight text-[#111111] sm:text-4xl">
            Cara {APP_NAME} Mencatat, Menghitung, dan Merapikan Usahamu
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-neutral-500 sm:text-[15px]">
            Sistem asisten AI berlapis yang dirancang untuk memahami catatan
            penjualan, menjaga margin, dan menyajikan laporan yang siap
            dipercaya.
          </p>
        </div>

        <div className="mt-14 grid grid-cols-1 items-center gap-10 lg:mt-16 lg:grid-cols-[1fr_240px_1fr] lg:gap-12">
          <div className="space-y-10 sm:space-y-14">
            {LEFT_STEPS.map((step) => (
              <StepCard key={step.number} step={step} />
            ))}
          </div>

          <IsometricLayersDiagram />

          <div className="space-y-10 sm:space-y-14">
            {RIGHT_STEPS.map((step) => (
              <StepCard key={step.number} step={step} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
