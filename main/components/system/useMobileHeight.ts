"use client";

import { useEffect } from "react";

// iOS and Android keyboards can resize only the visual viewport.
export function useMobileHeight() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const style = document.documentElement.style;
    function resize() {
      if (!viewport || viewport.scale !== 1) return;
      style.setProperty("--athena-height", viewport.height + "px");
      style.setProperty("--athena-top", viewport.offsetTop + "px");
    }
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
      style.removeProperty("--athena-height");
      style.removeProperty("--athena-top");
    };
  }, []);
}
