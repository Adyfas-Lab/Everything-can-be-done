"use client";

import { useEffect } from "react";
import type { Tool } from "./canvas-types";

type CanvasShortcutsOptions = {
  onEscape: () => void;
  onDelete: () => void;
  onSetTool: (tool: Tool) => void;
};

export function useCanvasShortcuts({
  onEscape,
  onDelete,
  onSetTool,
}: CanvasShortcutsOptions) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if (isTyping) return;
      if (event.key === "Escape") onEscape();
      if (event.key === "Delete" || event.key === "Backspace") onDelete();
      if (event.code === "Space") {
        event.preventDefault();
        onSetTool("hand");
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") onSetTool("select");
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [onDelete, onEscape, onSetTool]);
}
