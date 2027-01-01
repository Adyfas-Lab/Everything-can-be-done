"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ScrollChrome } from "./ScrollChrome";

interface NavbarShellProps {
  brand: ReactNode;
  actions: ReactNode;
}

export function NavbarShell({ brand, actions }: NavbarShellProps) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const isAbout = pathname === "/about";

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 24);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <>
      <ScrollChrome />
      <header className="fixed inset-x-0 top-4 z-50 flex justify-center px-4 sm:top-5">
      <nav
        aria-label="Navigasi utama"
        className={`flex w-full max-w-5xl items-center justify-between gap-2.5 rounded-full border px-3.5 py-2 backdrop-blur-md transition-[background-color,border-color,box-shadow] duration-300 sm:gap-4 sm:px-5 ${
          scrolled
            ? "border-white/20 bg-[#111111]/98 shadow-[0_18px_48px_rgba(0,0,0,0.42)]"
            : "border-white/10 bg-[#111111]/92 shadow-[0_12px_36px_rgba(0,0,0,0.28)]"
        }`}
      >
        {brand}

        <div className="flex shrink-0 items-center gap-2.5 sm:gap-4">
          {isAbout ? (
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap text-neutral-200 transition-colors hover:text-white sm:text-[13px]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Beranda</span>
            </Link>
          ) : (
            <Link
              href="/about"
              className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap text-neutral-300 transition-colors hover:text-white sm:text-[13px]"
            >
              Tentang
            </Link>
          )}
          {actions}
        </div>
      </nav>
    </header>
    </>
  );
}
