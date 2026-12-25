import { FileSpreadsheet, Sparkles } from "lucide-react";
import { APP_NAME } from "@/lib/brand";

function InstantSalesPreview() {
  return (
    <div className="flex h-[210px] flex-col justify-between rounded-xl border border-neutral-800 bg-[#141414] p-4 text-left">
      <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
        <span className="text-[11px] font-medium text-neutral-300">
          Catat penjualan baru
        </span>
        <span className="h-1.5 w-1.5 rounded-full bg-neutral-600" />
      </div>

      <div className="my-2 rounded-lg border border-white/10 bg-[#1C1C1C] p-3">
        <p className="text-[11px] leading-relaxed text-neutral-300">
          Terjual 42 kopi susu @18rb dan 15 roti bakar @15rb hari ini, modal
          bahan 380rb.
        </p>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="truncate text-[10px] text-neutral-500">
          {APP_NAME} menghitung otomatis...
        </span>
        <span className="shrink-0 rounded-full border border-white/15 bg-[#222222] px-2.5 py-1 text-[10px] font-medium text-white">
          Hitung Laba
        </span>
      </div>
    </div>
  );
}

function TransactionAnalysisPreview() {
  return (
    <div className="flex h-[210px] flex-col justify-between rounded-xl border border-neutral-800 bg-[#141414] p-4 text-left">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-300">
        <Sparkles className="h-3 w-3 text-[#4688F4]" />
        <span>Unggah data jualanmu</span>
      </div>

      <div className="flex flex-col items-center justify-center gap-2 py-2 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#1D1D1D] text-neutral-300">
          <FileSpreadsheet className="h-5 w-5" />
        </div>
        <span className="font-mono text-[11px] text-neutral-300">
          Rekap_Penjualan_Mei.xlsx
        </span>
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-white/5 bg-[#1B1B1B] px-3 py-2">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        <span className="truncate font-mono text-[10px] text-neutral-400">
          {APP_NAME} menganalisis laba &amp; HPP...
        </span>
      </div>
    </div>
  );
}

const REPORT_ROWS = [
  {
    name: "Laba_Rugi_Mei.xlsx",
    status: "Untung",
    badgeClass: "bg-[#4688F4]/15 text-[#6AA3FF]",
    dotClass: "bg-[#6AA3FF]",
  },
  {
    name: "Arus_Kas_Harian.csv",
    status: "Aman",
    badgeClass: "bg-emerald-500/15 text-emerald-400",
    dotClass: "bg-emerald-400",
  },
  {
    name: "Stok_Bahan_Baku.xlsx",
    status: "Cek Stok",
    badgeClass: "bg-amber-500/15 text-amber-300",
    dotClass: "bg-amber-400",
  },
];

function ReportControlPreview() {
  return (
    <div className="flex h-[210px] flex-col justify-between rounded-xl border border-neutral-800 bg-[#141414] p-4 text-left">
      <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
        <span className="text-[11px] font-medium text-neutral-300">
          Laporan Usaha
        </span>
        <span className="font-mono text-[10px] text-neutral-500">3 File</span>
      </div>

      <div className="space-y-2 pt-2">
        {REPORT_ROWS.map((row) => (
          <div
            key={row.name}
            className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-[#1B1B1B] px-2.5 py-2"
          >
            <span className="truncate font-mono text-[10px] text-neutral-300">
              {row.name}
            </span>
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${row.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${row.dotClass}`} />
              {row.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function FeaturesSection() {
  return (
    <section id="keunggulan" className="scroll-mt-24 py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="max-w-xl">
          <h2 className="text-3xl font-semibold tracking-tight text-[#111111] sm:text-4xl">
            Tiga Keunggulan Utama untuk Pedagang UMKM
          </h2>
          <p className="mt-3.5 text-sm leading-relaxed text-neutral-500 sm:text-[15px]">
            Semua yang kamu butuhkan untuk mencatat penjualan, mengecek laba
            rugi, dan memantau laporan usaha — ditenagai AI yang akurat.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          <article className="flex flex-col rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-5">
            <InstantSalesPreview />
            <div className="mt-5 px-1">
              <h3 className="text-base font-semibold text-[#111111]">
                Pencatatan Penjualan Instan
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-neutral-500 sm:text-[13px]">
                Ubah catatan jualan harian menjadi rekap transaksi terstruktur
                secara otomatis, tanpa perlu membuat rumus spreadsheet sendiri.
              </p>
            </div>
          </article>

          <article className="flex flex-col rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-5">
            <TransactionAnalysisPreview />
            <div className="mt-5 px-1">
              <h3 className="text-base font-semibold text-[#111111]">
                Analisis Transaksi &amp; Laba Rugi
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-neutral-500 sm:text-[13px]">
                Unggah struk atau file Excel/CSV untuk langsung memisahkan omzet
                kotor, potongan biaya, HPP, dan laba bersih usahamu.
              </p>
            </div>
          </article>

          <article className="flex flex-col rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-5">
            <ReportControlPreview />
            <div className="mt-5 px-1">
              <h3 className="text-base font-semibold text-[#111111]">
                Kontrol Laporan &amp; Stok Akurat
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-neutral-500 sm:text-[13px]">
                Pantau status keuangan, bandingkan performa harian, dan terima
                tanda peringatan saat stok atau margin perlu segera dicek.
              </p>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
