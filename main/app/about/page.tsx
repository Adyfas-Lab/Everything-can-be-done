import type { Metadata } from "next";
import { APP_NAME } from "@/lib/brand";
import { BottomCtaSection } from "@/components/landing/BottomCtaSection";
import { AboutHeroSection } from "@/components/about/AboutHeroSection";
import { AboutMissionSection } from "@/components/about/AboutMissionSection";
import { AboutPrinciplesSection } from "@/components/about/AboutPrinciplesSection";
import { AboutTeamSection } from "@/components/about/AboutTeamSection";
import { AboutTrajectorySection } from "@/components/about/AboutTrajectorySection";
import { Footer } from "@/components/landing/Footer";
import { Navbar } from "@/components/landing/Navbar";

export const metadata: Metadata = {
  title: `Tentang ${APP_NAME} — Asisten AI Bisnis untuk UMKM`,
  description: `Kenali misi, prinsip, tim, dan perjalanan ${APP_NAME} dalam membangun infrastruktur analisis bisnis cerdas untuk pelaku UMKM.`,
};

export default function AboutPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F7F7F8] text-[#111111]">
      <Navbar />
      <main className="flex-1">
        <AboutHeroSection />
        <AboutMissionSection />
        <AboutPrinciplesSection />
        <AboutTeamSection />
        <AboutTrajectorySection />
        <BottomCtaSection />
      </main>
      <Footer />
    </div>
  );
}
