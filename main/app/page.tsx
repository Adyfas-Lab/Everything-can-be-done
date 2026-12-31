import type { Metadata } from "next";
import { APP_NAME } from "@/lib/brand";
import { BottomCtaSection } from "@/components/landing/BottomCtaSection";
import { FaqSection } from "@/components/landing/FaqSection";
import { FeaturesSection } from "@/components/landing/FeaturesSection";
import { Footer } from "@/components/landing/Footer";
import { HeroSection } from "@/components/landing/HeroSection";
import { HowItWorksSection } from "@/components/landing/HowItWorksSection";
import { Navbar } from "@/components/landing/Navbar";

export const metadata: Metadata = {
  title: `${APP_NAME} — Workspace AI untuk Analisis Bisnis`,
  description:
    "Analisis data bisnis, buat visualisasi interaktif, hitung metrik, dan temukan insight untuk mengambil keputusan bisnis bersama Athena.",
};

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F7F7F8] text-[#111111]">
      <Navbar />
      <main className="flex-1">
        <HeroSection />
        <HowItWorksSection />
        <FeaturesSection />
        <FaqSection />
        <BottomCtaSection />
      </main>
      <Footer />
    </div>
  );
}
