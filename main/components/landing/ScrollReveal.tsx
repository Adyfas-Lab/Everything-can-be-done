"use client";

import { useEffect, useRef, type ReactNode } from "react";

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}

export function ScrollReveal({
  children,
  className = "",
  delayMs = 0,
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (prefersReducedMotion) return;

    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.95) return;

    node.classList.remove("translate-y-0", "opacity-100");
    node.classList.add("translate-y-5", "opacity-0");

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          node.classList.remove("translate-y-5", "opacity-0");
          node.classList.add("translate-y-0", "opacity-100");
          observer.disconnect();
        }
      },
      { threshold: 0.12 },
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      node.classList.remove("translate-y-5", "opacity-0");
      node.classList.add("translate-y-0", "opacity-100");
    };
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`translate-y-0 opacity-100 transition-[opacity,transform] duration-700 ease-out ${className}`}
    >
      {children}
    </div>
  );
}
