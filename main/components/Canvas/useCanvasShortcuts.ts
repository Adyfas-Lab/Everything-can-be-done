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
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const isInteractive =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.tagName === "BUTTON" ||
        target?.tagName === "A" ||
        target?.getAttribute("role") === "button" ||
        target?.isContentEditable;

      if (isInteractive) return;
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

    const onBlur = () => {
      onSetTool("select");
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [onDelete, onEscape, onSetTool]);
}
