"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { APP_NAME } from "@/lib/brand";
import { ScrollReveal } from "./ScrollReveal";

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question: `Apa itu ${APP_NAME}?`,
    answer: `${APP_NAME} adalah workspace AI yang membantu memahami data bisnis, menemukan masalah, dan menyiapkan keputusan yang tetap dikendalikan manusia.`,
  },
  {
    question: "Apakah mudah dipakai untuk pemula yang belum paham akuntansi?",
    answer:
      "Sangat mudah. Kamu cukup mengetik pertanyaan bisnis seperti chat biasa atau mengunggah file CSV/Excel. Semua ringkasan dan tabel disajikan dalam bahasa yang sederhana dan langsung bisa dipahami.",
  },
  {
    question: "Apakah bisa dipakai untuk berbagai jenis bisnis?",
    answer: `Bisa. Mulai dari kedai kopi, kuliner, ritel, jasa, hingga toko online dapat memakai ${APP_NAME} untuk menganalisis penjualan, memantau biaya, dan mengecek margin tiap produk.`,
  },
  {
    question: "Seberapa akurat perhitungan omzet dan laba rugi di sini?",
    answer:
      "Setiap hitungan angka diproses dengan mesin kalkulasi deterministik presisi tinggi dari data yang tersedia, bukan sekadar tebakan AI. Sistem juga melakukan pengecekan ulang otomatis sebelum menampilkan laporan akhir.",
  },
  {
    question: "Apakah data penjualan dan keuangan bisnis saya aman?",
    answer:
      "Ya. Data transaksi dan laporan keuangan tersimpan secara terisolasi sesuai akses akun workspace kamu sendiri, dengan perlindungan privasi dan persetujuan pengguna sebelum perubahan penting dijalankan.",
  },
];

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggleItem = (index: number) => {
    setOpenIndex((prev) => (prev === index ? null : index));
  };

  return (
    <section id="faq" className="scroll-mt-24 py-16 sm:py-24">
      <ScrollReveal className="mx-auto max-w-5xl px-5 sm:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-5">
            <h2 className="text-3xl font-semibold tracking-tight text-[#111111] sm:text-4xl">
              Semua yang Perlu Kamu Tahu tentang {APP_NAME}
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-neutral-500 sm:text-[15px]">
              Jawaban ringkas tentang cara kerja {APP_NAME}, keakuratan hitungan
              laba rugi, dan bagaimana asisten ini membantu analisis bisnismu
              setiap hari.
            </p>
          </div>

          <div className="divide-y divide-neutral-200 border-t border-b border-neutral-200 lg:col-span-7">
            {FAQ_ITEMS.map((item, index) => {
              const isOpen = openIndex === index;
              const triggerId = `faq-trigger-${index}`;
              const panelId = `faq-panel-${index}`;
              return (
                <div key={item.question} className="py-5">
                  <button
                    id={triggerId}
                    type="button"
                    onClick={() => toggleItem(index)}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    className="group flex w-full items-start justify-between gap-4 text-left"
                  >
                    <span className="text-sm font-semibold text-[#111111] transition-colors group-hover:text-[#2868D7] sm:text-[15px]">
                      {item.question}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 shrink-0 transition-[transform,color] duration-300 ${
                        isOpen
                          ? "rotate-45 text-[#2868D7]"
                          : "rotate-0 text-neutral-500 group-hover:text-[#111111]"
                      }`}
                    >
                      <Plus className="h-4 w-4" />
                    </span>
                  </button>

                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={triggerId}
                    inert={!isOpen}
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                      isOpen
                        ? "grid-rows-[1fr] opacity-100"
                        : "grid-rows-[0fr] opacity-0"
                    }`}
                  >
                    <div className="overflow-hidden">
                      <p className="pt-3 pr-8 text-xs leading-relaxed text-neutral-600 sm:text-sm">
                        {item.answer}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </ScrollReveal>
    </section>
  );
}
