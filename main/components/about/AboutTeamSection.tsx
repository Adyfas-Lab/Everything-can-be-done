"use client";

import { useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { APP_NAME } from "@/lib/brand";
import { ScrollReveal } from "@/components/landing/ScrollReveal";
import { SpotlightCard } from "./SpotlightCard";

interface LeaderItem {
  name: string;
  role: string;
  bio: string;
  imageSrc: string;
  imageClassName?: string;
}

const TEAM_MEMBERS: LeaderItem[] = [
  {
    name: "Ferdi Iskandar",
    role: "Backend & Project Manager",
    bio: `Mengoordinasikan pelaksanaan proyek serta membangun arsitektur backend dan integrasi sistem di balik ${APP_NAME}.`,
    imageSrc: "/images/team/team-1.jpg",
  },
  {
    name: "Muhamad Akbar Ramadhan",
    role: "Backend & AI Developer",
    bio: `Merancang mesin agen AI, alur pemrosesan data deterministik, serta pengembangan backend ${APP_NAME}.`,
    imageSrc: "/images/team/team-2.jpg",
  },
  {
    name: "Satria Putra Anugrah",
    role: "Front End Developer",
    bio: `Mengembangkan antarmuka web responsif, komponen interaktif, dan pengalaman visual workspace ${APP_NAME}.`,
    imageSrc: "/images/team/team-3.jpg",
    imageClassName: "object-cover object-center",
  },
  {
    name: "Muhammad Ridhan AisyFarizi",
    role: "UI/UX Designer",
    bio: `Merancang sistem desain, alur interaksi pengguna, dan tampilan ${APP_NAME} yang rapi serta mudah dipahami.`,
    imageSrc: "/images/team/team-4.jpg",
    imageClassName: "object-cover object-[50%_30%]",
  },
];

export function AboutTeamSection() {
  const [slide, setSlide] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const totalSlides = TEAM_MEMBERS.length;

  const goPrev = () => setSlide((prev) => (prev - 1 + totalSlides) % totalSlides);
  const goNext = () => setSlide((prev) => (prev + 1) % totalSlides);

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    if (touchStartX.current === null) return;
    const endX = event.changedTouches[0]?.clientX ?? touchStartX.current;
    const deltaX = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(deltaX) < 45) return;
    if (deltaX < 0) goNext();
    else goPrev();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      goNext();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      goPrev();
    }
  };

  return (
    <section className="bg-[#141513] py-20 text-white sm:py-28">
      <ScrollReveal className="mx-auto max-w-4xl px-5 sm:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Tim di Balik Sistem
            </h2>
            <p className="mt-2.5 max-w-md text-xs leading-relaxed text-[#9EA39A] sm:text-sm">
              Insinyur, pengembang AI, dan desainer produk yang berkolaborasi
              membangun {APP_NAME}.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-[#9EA39A] tabular-nums">
              {String(slide + 1).padStart(2, "0")} /{" "}
              {String(totalSlides).padStart(2, "0")}
            </span>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Lihat anggota tim sebelumnya"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#2A2D28] bg-[#1C1E1B] text-neutral-200 transition-colors hover:border-white/25 hover:bg-[#252824] hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Lihat anggota tim berikutnya"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#2A2D28] bg-[#1C1E1B] text-neutral-200 transition-colors hover:border-white/25 hover:bg-[#252824] hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-roledescription="carousel"
          aria-label="Tim Athena"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onKeyDown={handleKeyDown}
          className="mt-10 overflow-hidden rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4285F4]"
        >
          <div
            style={{ transform: `translateX(-${slide * 100}%)` }}
            className="flex transition-transform duration-500 ease-out"
          >
            {TEAM_MEMBERS.map((leader, index) => (
              <div key={leader.name} className="w-full shrink-0">
                <SpotlightCard className="group grid grid-cols-1 rounded-2xl border border-[#2A2D28] bg-[#1C1E1B] transition-colors duration-300 hover:border-white/20 md:grid-cols-[340px_1fr]">
                  <div className="relative aspect-4/5 w-full overflow-hidden bg-[#151714] sm:aspect-16/11 md:aspect-auto md:h-95">
                    <Image
                      src={leader.imageSrc}
                      alt={leader.name}
                      fill
                      unoptimized
                      sizes="(max-width: 768px) 100vw, 340px"
                      className={`${leader.imageClassName ?? "object-cover object-top"} transition-transform duration-500 ease-out group-hover:scale-[1.03]`}
                    />
                  </div>

                  <div className="flex flex-col justify-center gap-3 p-7 sm:p-10">
                    <span className="w-fit rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[11px] text-[#9EA39A]">
                      {String(index + 1).padStart(2, "0")} · {leader.role}
                    </span>
                    <h3 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                      {leader.name}
                    </h3>
                    <p className="mt-1 max-w-md text-sm leading-relaxed text-[#9EA39A] sm:text-[15px]">
                      {leader.bio}
                    </p>
                  </div>
                </SpotlightCard>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 flex items-center justify-center gap-2">
          {TEAM_MEMBERS.map((leader, index) => {
            const active = index === slide;
            return (
              <button
                key={leader.name}
                type="button"
                onClick={() => setSlide(index)}
                aria-label={`Lihat ${leader.name}`}
                aria-current={active ? "true" : undefined}
                className={`h-2 rounded-full transition-all duration-300 ${
                  active ? "w-7 bg-[#4285F4]" : "w-2 bg-white/25 hover:bg-white/45"
                }`}
              />
            );
          })}
        </div>
      </ScrollReveal>
    </section>
  );
}
