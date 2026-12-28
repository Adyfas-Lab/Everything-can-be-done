"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { APP_NAME } from "@/lib/brand";

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question: `Apa itu ${APP_NAME}?`,
    answer: `${APP_NAME} adalah platform asisten AI bisnis untuk pedagang UMKM yang membantu mencatat penjualan harian, menghitung omzet, HPP, serta laba rugi secara otomatis dan akurat.`,
  },
  {
    question: "Apakah mudah dipakai untuk pemula yang belum paham akuntansi?",
    answer:
      "Sangat mudah. Kamu cukup mengetik catatan jualan seperti chat biasa atau mengunggah file rekap Excel/CSV. Semua istilah dan ringkasan disajikan dalam bahasa yang sederhana dan langsung bisa dipahami.",
  },
  {
    question: "Apakah bisa dipakai untuk berbagai jenis usaha UMKM?",
    answer: `Bisa. Mulai dari kedai kopi, warung makan, toko sembako, fesyen, hingga toko online di marketplace dapat memakai ${APP_NAME} untuk mencatat transaksi, memantau stok, dan mengecek margin produk.`,
  },
  {
    question: "Seberapa akurat perhitungan omzet dan laba rugi di sini?",
    answer:
      "Setiap hitungan angka diproses dengan mesin kalkulasi deterministik presisi tinggi, bukan sekadar tebakan AI. Sistem juga melakukan pengecekan ulang otomatis sebelum menampilkan laporan akhir.",
  },
  {
    question: "Apakah data penjualan dan keuangan usaha saya aman?",
    answer:
      "Ya. Data transaksi dan laporan keuangan tersimpan secara terisolasi untuk ruang kerja usahamu sendiri, dengan perlindungan privasi agar informasi sensitif tetap terjaga.",
  },
];

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggleItem = (index: number) => {
    setOpenIndex((prev) => (prev === index ? null : index));
  };

  return (
    <section id="faq" className="scroll-mt-24 py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-5">
            <h2 className="text-3xl font-semibold tracking-tight text-[#111111] sm:text-4xl">
              Semua yang Perlu Kamu Tahu tentang {APP_NAME}
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-neutral-500 sm:text-[15px]">
              Jawaban ringkas tentang cara kerja {APP_NAME}, keakuratan hitungan
              laba rugi, dan bagaimana asisten ini membantu pembukuan usahamu
              setiap hari.
            </p>
          </div>

          <div className="divide-y divide-neutral-200 border-t border-b border-neutral-200 lg:col-span-7">
            {FAQ_ITEMS.map((item, index) => {
              const isOpen = openIndex === index;
              return (
                <div key={item.question} className="py-5">
                  <button
                    type="button"
                    onClick={() => toggleItem(index)}
                    aria-expanded={isOpen}
                    className="flex w-full items-start justify-between gap-4 text-left"
                  >
                    <span className="text-sm font-semibold text-[#111111] sm:text-[15px]">
                      {item.question}
                    </span>
                    <span className="mt-0.5 shrink-0 text-neutral-500">
                      {isOpen ? (
                        <Minus className="h-4 w-4" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                    </span>
                  </button>

                  {isOpen && (
                    <p className="mt-3 pr-8 text-xs leading-relaxed text-neutral-500 sm:text-[14px]">
                      {item.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
