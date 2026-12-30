"use client";

import { useLayoutEffect, useRef } from "react";
import { Trash2 } from "lucide-react";

type FrameActionsProps = {
  name: string;
  expanded: boolean;
  disabled: boolean;
  onExpand: () => void;
  onDelete: () => void;
};

export function FrameActions({
  name,
  expanded,
  disabled,
  onExpand,
  onDelete,
}: FrameActionsProps) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const bar = ref.current;
    const frame = bar?.parentElement;
    const world = frame?.closest(".athena-canvas-world");
    if (!bar || !frame || !world) return;

    // Cancel canvas zoom so both controls keep a consistent click target.
    function position() {
      if (!bar || !frame) return;
      const bounds = frame.getBoundingClientRect();
      bar.style.visibility =
        bounds.left >= innerWidth || bounds.right <= 0 || bounds.bottom <= 64
          ? "hidden"
          : "visible";
      const scale = bounds.width / frame.offsetWidth;
      if (!scale) return;
      const inset = 8;
      const space = innerWidth - bounds.right;
      const x =
        space >= bar.offsetWidth + 2 * inset
          ? inset
          : Math.min(0, space) - bar.offsetWidth - inset;
      const y = Math.min(
        Math.max(inset, 64 - bounds.top),
        Math.max(inset, bounds.height - bar.offsetHeight - inset),
      );
      bar.style.transform = `scale(${1 / scale}) translate(${x}px, ${y}px)`;
      bar.dataset.tip = space > 184 ? "right" : "left";
    }

    position();
    const observer = new MutationObserver(position);
    for (const el of [frame, world]) {
      observer.observe(el, {
        attributes: true,
        attributeFilter: ["style", "class"],
      });
    }
    const resize = new ResizeObserver(position);
    resize.observe(frame);
    resize.observe(world);
    window.addEventListener("resize", position);
    return () => {
      observer.disconnect();
      resize.disconnect();
      window.removeEventListener("resize", position);
    };
  }, []);

  const expandLabel = expanded ? "Kembali" : "Expand";
  const button =
    "group relative grid size-8 place-items-center rounded-full transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-blue-300";
  const tooltip =
    "pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/15 bg-[#1c1d21] px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 in-data-[tip=right]:left-[calc(100%+12px)] in-data-[tip=left]:right-[calc(100%+12px)]";

  return (
    <div
      ref={ref}
      role="group"
      aria-label={`Aksi kanvas ${name}`}
      onClick={(event) => event.stopPropagation()}
      className="absolute top-0 left-full z-40 flex origin-top-left cursor-default flex-col gap-1 rounded-full border border-white/15 bg-[#1c1d21] p-1 text-white shadow-lg"
    >
      <button
        type="button"
        aria-label={expandLabel}
        className={button}
        onClick={onExpand}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d={expanded ? "M13 4v7h7M4 13h7v7" : "M13 5h6v6M5 13v6h6"} />
        </svg>
        <span aria-hidden="true" className={tooltip}>
          {expandLabel}
          {expanded && <kbd className="ml-2 text-white/60">Esc</kbd>}
        </span>
      </button>
      <button
        type="button"
        aria-label="Hapus kanvas"
        className={
          button +
          " enabled:hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-40"
        }
        disabled={disabled}
        onClick={onDelete}
      >
        <Trash2 size={16} strokeWidth={1.8} aria-hidden="true" />
        <span aria-hidden="true" className={tooltip}>
          Hapus kanvas
        </span>
      </button>
    </div>
  );
}
