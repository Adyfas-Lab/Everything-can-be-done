"use client";

import { useEffect, useState, type RefObject } from "react";
import type { CanvasLinkDto, ResolvedCanvasComponent } from "@/lib/ai-ui/schemas";

type ConnectorPath = {
  id: string;
  d: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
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
  const [paths, setPaths] = useState<ConnectorPath[]>([]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || links.length === 0) {
      return;
    }

    const titleById = new Map(components.map((c) => [c.id, c.title]));

    const measure = () => {
      const containerRect = container.getBoundingClientRect();
      const next: ConnectorPath[] = [];

      for (const link of links) {
        const srcEl = container.querySelector<HTMLElement>(
          `[data-component-id="${CSS.escape(link.source_component_id)}"]`,
        );
        const tgtEl = container.querySelector<HTMLElement>(
          `[data-component-id="${CSS.escape(link.target_component_id)}"]`,
        );
        if (!srcEl || !tgtEl) continue;

        const sr = srcEl.getBoundingClientRect();
        const tr = tgtEl.getBoundingClientRect();

        const sameColumn = Math.abs(sr.left - tr.left) < 40;
        let x1: number;
        let y1: number;
        let x2: number;
        let y2: number;
        let d: string;

        if (tr.left > sr.right - 20) {
          x1 = sr.right - containerRect.left;
          y1 = sr.top + sr.height / 2 - containerRect.top;
          x2 = tr.left - containerRect.left;
          y2 = tr.top + tr.height / 2 - containerRect.top;
          const dx = Math.max(40, Math.abs(x2 - x1) * 0.45);
          d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
        } else if (sr.left > tr.right - 20) {
          x1 = sr.left - containerRect.left;
          y1 = sr.top + sr.height / 2 - containerRect.top;
          x2 = tr.right - containerRect.left;
          y2 = tr.top + tr.height / 2 - containerRect.top;
          const dx = Math.max(40, Math.abs(x2 - x1) * 0.45);
          d = `M ${x1} ${y1} C ${x1 - dx} ${y1}, ${x2 + dx} ${y2}, ${x2} ${y2}`;
        } else {
          x1 = sr.left + sr.width / 2 - containerRect.left;
          y1 = (sr.top < tr.top ? sr.bottom : sr.top) - containerRect.top;
          x2 = tr.left + tr.width / 2 - containerRect.left;
          y2 = (sr.top < tr.top ? tr.top : tr.bottom) - containerRect.top;
          const dy = Math.max(28, Math.abs(y2 - y1) * 0.45);
          const sign = sr.top < tr.top ? 1 : -1;
          d = sameColumn
            ? `M ${x1} ${y1} L ${x2} ${y2}`
            : `M ${x1} ${y1} C ${x1} ${y1 + dy * sign}, ${x2} ${y2 - dy * sign}, ${x2} ${y2}`;
        }

        const srcName = titleById.get(link.source_component_id) ?? "Sumber";
        const tgtName = titleById.get(link.target_component_id) ?? "Target";
        next.push({
          id: link.id,
          d,
          x1,
          y1,
          x2,
          y2,
          label: `${srcName} (${link.source_port}) ke ${tgtName} (${link.target_port})`,
        });
      }

      setPaths(next);
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(container);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [containerRef, links, components]);

  if (links.length === 0) return null;

  const visiblePaths = links.length === 0 ? [] : paths;
  const titleById = new Map(components.map((c) => [c.id, c.title]));

  return (
    <>
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 hidden h-full w-full overflow-visible md:block"
      >
        <defs>
          <marker
            id="athena-link-arrow"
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
        {visiblePaths.map((p) => (
          <g key={p.id}>
            <path
              d={p.d}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={1.75}
              strokeOpacity={0.7}
              markerEnd="url(#athena-link-arrow)"
            />
            <circle cx={p.x1} cy={p.y1} r={3.5} fill="var(--accent)" />
          </g>
        ))}
      </svg>

      <aside
        aria-label="Koneksi antar komponen"
        className="mt-4 rounded-xl border border-line bg-surface-warm px-4 py-3"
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
                <span className="text-ink-secondary">({link.source_port})</span>{" "}
                <span className="text-accent-hover">ke</span>{" "}
                <span className="font-medium">{tgtName}</span>{" "}
                <span className="text-ink-secondary">({link.target_port})</span>
              </li>
            );
          })}
        </ul>
      </aside>
    </>
  );
}
