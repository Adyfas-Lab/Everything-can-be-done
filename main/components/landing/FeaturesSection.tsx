"use client";

import { useState } from "react";
import { LayoutGrid } from "lucide-react";
import { APP_NAME } from "@/lib/brand";
import { ScrollReveal } from "./ScrollReveal";

function ChatAndFilePreview() {
  const [analyzed, setAnalyzed] = useState(false);

  return (
    <div className="flex min-h-56 flex-col justify-between rounded-xl border border-neutral-200 bg-white p-4 text-left">
      <div className="flex items-center justify-between border-b border-neutral-200 pb-2.5">
        <span className="text-[11px] font-medium text-neutral-700">
          Contoh chat Athena
        </span>
        <span
          className={`h-1.5 w-1.5 rounded-full transition-colors ${
            analyzed ? "bg-emerald-400" : "bg-neutral-400"
          }`}
        />
      </div>

      <div
        className="my-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3"
        aria-live="polite"
      >
        {analyzed ? (
          <p className="text-[11px] leading-relaxed text-emerald-800">
            Kopi susu menghasilkan laba kotor Rp8.000 per porsi.
          </p>
        ) : (
          <p className="text-[11px] leading-relaxed text-neutral-700">
            Menu mana yang laba kotornya paling besar per porsi?
          </p>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="truncate text-[10px] text-neutral-500">
          Data contoh
        </span>
        <button
          type="button"
          onClick={() => setAnalyzed((prev) => !prev)}
          className="shrink-0 rounded-full border border-blue-700 bg-blue-700 px-2.5 py-1 text-[10px] font-medium text-white transition-colors hover:border-blue-800 hover:bg-blue-800"
        >
          {analyzed ? "Lihat pertanyaan" : "Lihat jawaban"}
        </button>
      </div>
    </div>
  );
}

function CanvasInsightPreview() {
  return (
    <div className="flex min-h-56 flex-col justify-between rounded-xl border border-neutral-200 bg-white p-4 text-left">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-700">
        <LayoutGrid className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
        <span>Contoh kanvas margin</span>
      </div>

      <table className="my-2 w-full text-[11px] text-neutral-700">
        <caption className="sr-only">Contoh laba kotor per porsi</caption>
        <thead className="border-b border-neutral-200">
          <tr>
            <th scope="col" className="py-2 font-medium">Menu</th>
            <th scope="col" className="py-2 text-right font-medium">Laba/porsi</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-neutral-100">
            <td className="py-2">Kopi susu</td>
            <td className="py-2 text-right tabular-nums">Rp8.000</td>
          </tr>
          <tr>
            <td className="py-2">Teh lemon</td>
            <td className="py-2 text-right tabular-nums">Rp5.000</td>
          </tr>
        </tbody>
      </table>

      <p className="rounded-md bg-blue-50 px-2.5 py-2 text-[11px] text-blue-800">
        Laba per porsi = harga jual − biaya per porsi
      </p>
    </div>
  );
}

const CANVAS_ROWS = [
  { name: "Formulir menu", note: "Isi nama menu, harga jual, dan biaya per porsi." },
  { name: "Tabel menu", note: "Data yang kamu simpan masuk sebagai baris baru." },
  { name: "Grafik laba", note: "Grafik yang terhubung ikut diperbarui." },
];

function ConnectedControlPreview() {
  const [selected, setSelected] = useState(0);

  return (
    <div className="flex min-h-56 flex-col justify-between rounded-xl border border-neutral-200 bg-white p-4 text-left">
      <div className="flex items-center justify-between border-b border-neutral-200 pb-2">
        <span className="text-[11px] font-medium text-neutral-700">
          Contoh data terhubung
        </span>
        <span className="font-mono text-[10px] text-neutral-500">Kanvas</span>
      </div>

      <div className="space-y-1.5 py-1">
        {CANVAS_ROWS.map((row, idx) => (
          <button
            key={row.name}
            type="button"
            aria-pressed={selected === idx}
            onClick={() => setSelected(idx)}
            className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
              selected === idx
                ? "border-blue-200 bg-blue-50"
                : "border-neutral-200 bg-neutral-50 hover:border-neutral-300"
            }`}
          >
            <span className="truncate font-mono text-[10px] text-neutral-700">
              {row.name}
            </span>
          </button>
        ))}
      </div>

      <p className="text-[11px] leading-relaxed text-neutral-600" aria-live="polite">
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
            Ajukan pertanyaan tentang data usaha, lihat hasilnya di kanvas,
            lalu gunakan formulir untuk memperbarui analisis.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          <article className="group flex flex-col rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(15,23,42,0.08)] sm:p-5">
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

          <article className="group flex flex-col rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(15,23,42,0.08)] sm:p-5">
            <CanvasInsightPreview />
            <div className="mt-5 px-1">
              <h3 className="text-base font-semibold text-[#111111]">
                Tabel dan Grafik di Kanvas
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-neutral-500 sm:text-[13px]">
                Bandingkan hasil seperti laba kotor per porsi dalam tabel dan
                grafik yang Athena susun di kanvas.
              </p>
            </div>
          </article>

          <article className="group flex flex-col rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(15,23,42,0.08)] sm:p-5">
            <ConnectedControlPreview />
            <div className="mt-5 px-1">
              <h3 className="text-base font-semibold text-[#111111]">
                Formulir Terhubung
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-neutral-500 sm:text-[13px]">
                Simpan data baru lewat formulir di kanvas. Tabel dan grafik yang
                terhubung ikut diperbarui saat data masuk.
              </p>
            </div>
          </article>
        </div>
      </ScrollReveal>
    </section>
  );
}
