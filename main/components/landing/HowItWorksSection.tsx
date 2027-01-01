"use client";

import { useState } from "react";
import { APP_NAME } from "@/lib/brand";
import { IsometricLayersDiagram } from "./IsometricLayersDiagram";
import { ScrollReveal } from "./ScrollReveal";

interface WorkflowStep {
  number: "01" | "02" | "03" | "04";
  layer: 1 | 2 | 3;
  title: string;
  description: string;
}

const LEFT_STEPS: WorkflowStep[] = [
  {
    number: "01",
    layer: 1,
    title: "Mulai dari pertanyaan atau data",
    description:
      "Tulis apa yang ingin kamu cari tahu, seperti “Menu mana yang paling menguntungkan?” Kamu juga bisa unggah CSV atau Excel di workspace.",
  },
  {
    number: "03",
    layer: 2,
    title: "Lihat hasilnya di kanvas",
    description: `${APP_NAME} menghitung dari data yang tersedia dan menampilkan hasilnya dalam tabel atau grafik. Kamu bisa membandingkan laba per menu dan melihat alasannya.`,
  },
];

const RIGHT_STEPS: WorkflowStep[] = [
  {
    number: "02",
    layer: 1,
    title: `${APP_NAME} memeriksa datanya`,
    description: `${APP_NAME} memeriksa kolom yang tersedia dan memilih data yang relevan. Kalau informasi penting seperti harga jual atau biaya per porsi belum tersedia, ${APP_NAME} akan meminta detailnya.`,
  },
  {
    number: "04",
    layer: 3,
    title: "Tambahkan data, perbarui analisis",
    description: `Minta ${APP_NAME} menyiapkan formulir yang terhubung ke analisis. Saat kamu menyimpan data baru, tabel dan grafik yang terhubung ikut diperbarui.`,
  },
];

function StepCard({
  step,
  active,
  onSelect,
}: {
  step: WorkflowStep;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      onMouseEnter={onSelect}
      className={`w-full rounded-xl p-4 text-left transition-[background-color,box-shadow] duration-300 ${
        active
          ? "bg-white shadow-[0_8px_28px_rgba(66,133,244,0.1)] ring-1 ring-[#4285F4]/25"
          : "hover:bg-white/60"
      }`}
    >
      <div
        className={`mb-3 flex items-center justify-between border-t border-dashed pt-3 transition-colors ${
          active ? "border-[#4285F4]/50" : "border-neutral-300"
        }`}
      >
        <span
          aria-hidden="true"
          className={`h-2 w-2 rounded-full transition-colors ${
            active ? "bg-[#4285F4]" : "bg-neutral-700"
          }`}
        />
        <span
          className={`font-mono text-[11px] font-medium transition-colors ${
            active ? "text-[#2868D7]" : "text-neutral-600"
          }`}
        >
          {step.number}
        </span>
      </div>
      <h3 className="text-sm font-semibold text-[#111111] sm:text-[15px]">
        {step.title}
      </h3>
      <p className="mt-2 text-xs leading-relaxed text-neutral-500 sm:text-[13px]">
        {step.description}
      </p>
    </button>
  );
}

export function HowItWorksSection() {
  const [activeStep, setActiveStep] = useState<WorkflowStep["number"]>("01");

  const allSteps = [...LEFT_STEPS, ...RIGHT_STEPS];
  const activeLayer =
    allSteps.find((s) => s.number === activeStep)?.layer ?? 1;

  return (
    <section id="cara-kerja" className="scroll-mt-24 py-20 sm:py-24">
      <ScrollReveal className="mx-auto max-w-5xl px-5 sm:px-8">
        <div className="flex max-w-2xl flex-col items-start text-left sm:mx-auto sm:items-center sm:text-center">
          <h2 className="text-3xl font-semibold tracking-tight text-[#111111] sm:text-4xl">
            Dari data usaha ke analisis yang bisa kamu pakai
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-neutral-500 sm:text-[15px]">
            Tulis pertanyaan atau bawa data usahamu. {APP_NAME} memahami apa
            yang ingin kamu cari tahu, menghitung dari data yang tersedia, lalu
            menyusun hasilnya di kanvas.
          </p>
        </div>

        <div className="mt-14 grid grid-cols-1 items-center gap-8 lg:mt-16 lg:grid-cols-[1fr_240px_1fr] lg:gap-10">
          <div className="space-y-6 sm:space-y-8">
            {LEFT_STEPS.map((step) => (
              <StepCard
                key={step.number}
                step={step}
                active={activeStep === step.number}
                onSelect={() => setActiveStep(step.number)}
              />
            ))}
          </div>

          <IsometricLayersDiagram activeLayer={activeLayer} />

          <div className="space-y-6 sm:space-y-8">
            {RIGHT_STEPS.map((step) => (
              <StepCard
                key={step.number}
                step={step}
                active={activeStep === step.number}
                onSelect={() => setActiveStep(step.number)}
              />
            ))}
          </div>
        </div>
      </ScrollReveal>
    </section>
  );
}
