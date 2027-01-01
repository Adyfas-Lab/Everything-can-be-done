"use client";

import "./scroll-chrome.css";
import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";

export function ScrollChrome() {
  const barRef = useRef<HTMLDivElement | null>(null);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const supportsTimeline =
      typeof CSS !== "undefined" &&
      CSS.supports("animation-timeline", "scroll()");

    const update = () => {
      const scrollTop = window.scrollY;
      if (!supportsTimeline && barRef.current) {
        const docHeight =
          document.documentElement.scrollHeight - window.innerHeight;
        const ratio =
          docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0;
        barRef.current.style.transform = `scaleX(${ratio})`;
      }
      const nextShowTop = scrollTop > 360;
      setShowTop((prev) => (prev === nextShowTop ? prev : nextShowTop));
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    if (!supportsTimeline) {
      window.addEventListener("resize", update, { passive: true });
    }
    return () => {
      window.removeEventListener("scroll", update);
      if (!supportsTimeline) {
        window.removeEventListener("resize", update);
      }
    };
  }, []);

  const scrollToTop = () => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  };

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-60 h-0.5 bg-transparent"
      >
        <div
          ref={barRef}
          style={{ transform: "scaleX(0)" }}
          className="athena-scroll-progress-bar h-full origin-left bg-linear-to-r from-[#2868D7] via-[#4285F4] to-[#93C5FD]"
        />
      </div>

      <button
        type="button"
        onClick={scrollToTop}
        tabIndex={showTop ? 0 : -1}
        aria-hidden={!showTop}
        aria-label="Kembali ke atas"
        className={`fixed right-5 bottom-5 z-40 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#111111]/90 text-white shadow-[0_10px_28px_rgba(0,0,0,0.28)] backdrop-blur-md transition-[opacity,transform,background-color,border-color] duration-300 hover:border-[#2868D7] hover:bg-[#2868D7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2868D7] sm:right-7 sm:bottom-7 ${
          showTop
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-4 opacity-0"
        }`}
      >
        <ArrowUp className="h-4 w-4" aria-hidden="true" />
      </button>
    </>
  );
}
