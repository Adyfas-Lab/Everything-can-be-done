"use client";

import { useState } from "react";
import { FileSpreadsheet, Sparkles } from "lucide-react";
import { APP_NAME } from "@/lib/brand";
import { ScrollReveal } from "./ScrollReveal";

function ChatAndFilePreview() {
  const [analyzed, setAnalyzed] = useState(false);

  return (
    <div className="flex h-52.5 flex-col justify-between rounded-xl border border-neutral-800 bg-[#141414] p-4 text-left">
      <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
        <span className="text-[11px] font-medium text-neutral-300">
          Tanya data bisnis
        </span>
        <span
          className={`h-1.5 w-1.5 rounded-full transition-colors ${
            analyzed ? "bg-emerald-400" : "bg-neutral-600"
          }`}
        />
      </div>

      <div className="my-2 rounded-lg border border-white/10 bg-[#1C1C1C] p-3">
        {analyzed ? (
          <p className="text-[11px] leading-relaxed text-emerald-300">
            Laba tertinggi: Kopi Susu (+42%). 2 menu margin tipis ditandai di
            kanvas.
          </p>
        ) : (
          <p className="text-[11px] leading-relaxed text-neutral-300">
            Menu mana yang labanya paling besar bulan ini? Tandai juga yang
            marginnya tipis jika biaya bahan naik 15%.
          </p>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="truncate text-[10px] text-neutral-500">
          {analyzed
            ? "Ringkasan siap diperiksa"
            : `${APP_NAME} menghitung dari data...`}
        </span>
        <button
          type="button"
          onClick={() => setAnalyzed((prev) => !prev)}
          className="shrink-0 rounded-full border border-white/15 bg-[#222222] px-2.5 py-1 text-[10px] font-medium text-white transition-colors hover:border-[#4285F4] hover:bg-[#4285F4]"
        >
          {analyzed ? "Ulangi" : "Analisis"}
        </button>
      </div>
    </div>
  );
}

function CanvasInsightPreview() {
  return (
    <div className="flex h-52.5 flex-col justify-between rounded-xl border border-neutral-800 bg-[#141414] p-4 text-left">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-300">
        <Sparkles className="h-3 w-3 text-[#4688F4]" />
        <span>Unggah data bisnismu</span>
      </div>

      <div className="flex flex-col items-center justify-center gap-2 py-2 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#1D1D1D] text-neutral-300 transition-all duration-300 group-hover:scale-105 group-hover:border-[#4285F4]/50 group-hover:text-[#6AA3FF]">
          <FileSpreadsheet className="h-5 w-5" />
        </div>
        <span className="font-mono text-[11px] text-neutral-300">
          Data_Penjualan_Bisnis.xlsx
        </span>
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-white/5 bg-[#1B1B1B] px-3 py-2">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
        <span className="truncate font-mono text-[10px] text-neutral-400">
          {APP_NAME} menyusun tabel &amp; grafik kanvas...
        </span>
      </div>
    </div>
  );
}

const CANVAS_ROWS = [
  {
    name: "Margin_Produk.xlsx",
    status: "Untung",
    note: "Margin rata-rata naik +8,4% minggu ini",
    badgeClass: "bg-[#4688F4]/15 text-[#6AA3FF]",
    dotClass: "bg-[#6AA3FF]",
  },
  {
    name: "Ringkasan_Laba.csv",
    status: "Terhubung",
    note: "Formulir input otomatis memperbarui grafik",
    badgeClass: "bg-emerald-500/15 text-emerald-400",
    dotClass: "bg-emerald-400",
  },
  {
    name: "Biaya_Bahan.xlsx",
    status: "Perlu Cek",
    note: "2 pos biaya naik melebihi batas wajar",
    badgeClass: "bg-amber-500/15 text-amber-300",
    dotClass: "bg-amber-400",
  },
];

function ConnectedControlPreview() {
  const [selected, setSelected] = useState(0);

  return (
    <div className="flex h-52.5 flex-col justify-between rounded-xl border border-neutral-800 bg-[#141414] p-4 text-left">
      <div className="flex items-center justify-between border-b border-white/5 pb-2">
        <span className="text-[11px] font-medium text-neutral-300">
          Kanvas Bisnis
        </span>
        <span className="font-mono text-[10px] text-neutral-500">3 Sumber</span>
      </div>

      <div className="space-y-1.5 py-1">
        {CANVAS_ROWS.map((row, idx) => (
          <button
            key={row.name}
            type="button"
            onClick={() => setSelected(idx)}
            className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
              selected === idx
                ? "border-white/20 bg-[#232323]"
                : "border-white/5 bg-[#1B1B1B] hover:border-white/15"
            }`}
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
          </button>
        ))}
      </div>

      <p className="truncate font-mono text-[10px] text-neutral-400">
        {CANVAS_ROWS[selected]?.note}
      </p>
    </div>
  );
}

export function FeaturesSection() {
  return (
    <section id="keunggulan" className="scroll-mt-24 py-16 sm:py-24">
      <ScrollReveal className="mx-auto max-w-5xl px-5 sm:px-8">
        <div className="max-w-xl">
          <h2 className="text-3xl font-semibold tracking-tight text-[#111111] sm:text-4xl">
            Tiga Keunggulan Utama {APP_NAME} untuk Bisnis
          </h2>
          <p className="mt-3.5 text-sm leading-relaxed text-neutral-500 sm:text-[15px]">
            Semua yang kamu butuhkan untuk memahami data bisnis, menemukan
            masalah, dan menyusun keputusan yang tetap berada di bawah
            kendalimu.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          <article className="group flex flex-col rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(15,23,42,0.08)] sm:p-5">
            <ChatAndFilePreview />
            <div className="mt-5 px-1">
              <h3 className="text-base font-semibold text-[#111111]">
                Analisis Data dari Chat &amp; File
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-neutral-500 sm:text-[13px]">
                Tanyakan langsung kondisi bisnismu atau unggah file CSV dan
                Excel. {APP_NAME} memilih kolom relevan serta menghitung omzet,
                biaya, dan margin tanpa rumus manual.
              </p>
            </div>
          </article>

          <article className="group flex flex-col rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(15,23,42,0.08)] sm:p-5">
            <CanvasInsightPreview />
            <div className="mt-5 px-1">
              <h3 className="text-base font-semibold text-[#111111]">
                Kanvas Visual &amp; Deteksi Masalah
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-neutral-500 sm:text-[13px]">
                Hasil hitungan disajikan langsung dalam tabel dan grafik di
                kanvas bisnis, lengkap dengan perbandingan performa dan tanda
                pada item yang perlu dicek.
              </p>
            </div>
          </article>

          <article className="group flex flex-col rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(15,23,42,0.08)] sm:p-5">
            <ConnectedControlPreview />
            <div className="mt-5 px-1">
              <h3 className="text-base font-semibold text-[#111111]">
                Formulir Terhubung &amp; Kendali Penuh
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-neutral-500 sm:text-[13px]">
                Tambahkan data bisnis baru lewat formulir yang terhubung agar
                tabel dan grafik ikut diperbarui, sementara setiap keputusan
                tetap menunggu persetujuanmu.
              </p>
            </div>
          </article>
        </div>
      </ScrollReveal>
    </section>
  );
}
