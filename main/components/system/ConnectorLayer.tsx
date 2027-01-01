"use client";

import { useEffect, useId, useState, type RefObject } from "react";
import { getCamera, subscribeCamera } from "@/lib/ai-ui/camera-store";
import type {
  CanvasLinkDto,
  ResolvedCanvasComponent,
} from "@/lib/ai-ui/schemas";

type ConnectorPath = {
  id: string;
  d: string;
  x1: number;
  y1: number;
};

type ConnectorLayerProps = {
  containerRef: RefObject<HTMLDivElement | null>;
  links: CanvasLinkDto[];
  components: ResolvedCanvasComponent[];
};

export function ConnectorLayer({
  containerRef,
  links,
  components,
}: ConnectorLayerProps) {
  const arrowMarkerId = useId();
  const [drawing, setDrawing] = useState<{
    links: CanvasLinkDto[];
    paths: ConnectorPath[];
  } | null>(null);
  const paths = drawing?.links === links ? drawing.paths : [];

  useEffect(() => {
    const container = containerRef.current;
    if (!container || links.length === 0) return;

    // Field mappings stay in the connection list. Draw one arrow per frame pair.
    const pairs = new Map<string, [HTMLElement, HTMLElement]>();
    const frames = new Map(
      Array.from(
        container.querySelectorAll<HTMLElement>("[data-frame-id]"),
        (el) => [el.dataset.frameId, el] as const,
      ),
    );
    for (const { source_canvas_id: from, target_canvas_id: to } of links) {
      if (!from || !to || from === to) continue;
      const source = frames.get(from);
      const target = frames.get(to);
      if (source && target) pairs.set(from + ":" + to, [source, target]);
    }
    if (!pairs.size) return;

    const measure = () => {
      const rawScale = getCamera().scale;
      const safeScale = rawScale > 0 ? rawScale : 1;
      const containerRect = container.getBoundingClientRect();
      const next: ConnectorPath[] = [];

      for (const [id, [srcEl, tgtEl]] of pairs) {
        const srScreen = srcEl.getBoundingClientRect();
        const trScreen = tgtEl.getBoundingClientRect();
        const sr = {
          left: (srScreen.left - containerRect.left) / safeScale,
          top: (srScreen.top - containerRect.top) / safeScale,
          right: (srScreen.right - containerRect.left) / safeScale,
          bottom: (srScreen.bottom - containerRect.top) / safeScale,
          width: srScreen.width / safeScale,
          height: srScreen.height / safeScale,
        };
        const tr = {
          left: (trScreen.left - containerRect.left) / safeScale,
          top: (trScreen.top - containerRect.top) / safeScale,
          right: (trScreen.right - containerRect.left) / safeScale,
          bottom: (trScreen.bottom - containerRect.top) / safeScale,
          width: trScreen.width / safeScale,
          height: trScreen.height / safeScale,
        };

        // Keep both the dot and arrowhead clear of the frame borders.
        const gap = 6;
        const horizontal = Math.max(tr.left - sr.right, sr.left - tr.right);
        const vertical = Math.max(tr.top - sr.bottom, sr.top - tr.bottom);
        if (Math.max(horizontal, vertical) < 2 * gap + 6) continue;
        let x1: number;
        let y1: number;
        let x2: number;
        let y2: number;
        let d: string;

        if (horizontal > vertical) {
          x1 = tr.left > sr.right ? sr.right + gap : sr.left - gap;
          y1 = sr.top + sr.height / 2;
          x2 = tr.left > sr.right ? tr.left - gap : tr.right + gap;
          y2 = tr.top + tr.height / 2;
          const mid = (x1 + x2) / 2;
          d = `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`;
        } else {
          x1 = sr.left + sr.width / 2;
          y1 = tr.top > sr.bottom ? sr.bottom + gap : sr.top - gap;
          x2 = tr.left + tr.width / 2;
          y2 = tr.top > sr.bottom ? tr.top - gap : tr.bottom + gap;
          const mid = (y1 + y2) / 2;
          d = `M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2}`;
        }
        next.push({ id, d, x1, y1 });
      }

      setDrawing({ links, paths: next });
    };

    let rafId: number | null = null;
    const scheduleMeasure = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        measure();
      });
    };

    scheduleMeasure();
    const enterTimer = window.setTimeout(measure, 540);
    const ro = new ResizeObserver(measure);
    ro.observe(container);
    const mo = new MutationObserver(scheduleMeasure);
    container.querySelectorAll("[data-frame-id]").forEach((el) => {
      mo.observe(el, { attributes: true, attributeFilter: ["style"] });
      ro.observe(el);
    });
    window.addEventListener("resize", measure);
    let lastScale = getCamera().scale;
    const unsubscribe = subscribeCamera(() => {
      const nextScale = getCamera().scale;
      if (nextScale === lastScale) return;
      lastScale = nextScale;
      scheduleMeasure();
    });
    return () => {
      unsubscribe();
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.clearTimeout(enterTimer);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [containerRef, links]);

  if (links.length === 0) return null;

  const titleById = new Map(components.map((c) => [c.id, c.title]));

  return (
    <>
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 hidden h-full w-full overflow-visible md:block"
      >
        <defs>
          <marker
            id={arrowMarkerId}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--accent)" />
          </marker>
        </defs>
        {paths.map((p) => (
          <g key={p.id}>
            <path
              d={p.d}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={1.75}
              strokeOpacity={0.7}
              markerEnd={`url(#${arrowMarkerId})`}
            />
            <circle cx={p.x1} cy={p.y1} r={3.5} fill="var(--accent)" />
          </g>
        ))}
      </svg>

      <aside
        aria-label="Koneksi antar komponen"
        data-canvas-interactive
        className="relative z-20 mt-4 rounded-xl border border-line bg-surface-warm px-4 py-3"
      >
        <h3 className="text-xs font-semibold text-ink-secondary">
          Koneksi aktif ({links.length})
        </h3>
        <ul className="mt-2 flex flex-wrap gap-2">
          {links.map((link) => {
            const srcName = titleById.get(link.source_component_id) ?? "Sumber";
            const tgtName = titleById.get(link.target_component_id) ?? "Target";
            return (
              <li
                key={link.id}
                className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs text-ink"
              >
                <span className="font-medium">{srcName}</span>{" "}
                <span className="text-accent-hover">ke</span>{" "}
                <span className="font-medium">{tgtName}</span>{" "}
                <span className="text-ink-secondary">
                  {link.target_port
                    .replace(/^column:/, "")
                    .replaceAll("_", " ")}
                </span>
              </li>
            );
          })}
        </ul>
      </aside>
    </>
  );
}
