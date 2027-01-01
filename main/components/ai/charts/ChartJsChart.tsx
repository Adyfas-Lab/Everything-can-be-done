"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Chart as ChartInstance } from "chart.js";
import type { ChartModel } from "@/lib/ai-ui/chart-spec";
import {
  DEFAULT_CHART_PALETTE,
  type ChartThemePalette,
} from "./build-chart-config";
import { CHART_ADAPTER_REGISTRY } from "./registry";

type ChartJsChartProps = {
  model: ChartModel;
  heightClassName?: string;
  showLegend?: boolean;
};

function readPaletteFromElement(el: HTMLElement): ChartThemePalette {
  const styles = getComputedStyle(el);
  const pick = (name: string, fallback: string) =>
    styles.getPropertyValue(name).trim() || fallback;
  const accent = pick("--accent", DEFAULT_CHART_PALETTE.accent);
  const ink = pick("--ink", DEFAULT_CHART_PALETTE.ink);
  const inkSecondary = pick("--ink-secondary", DEFAULT_CHART_PALETTE.inkSecondary);
  const line = pick("--line", DEFAULT_CHART_PALETTE.line);
  const positive = pick("--positive", DEFAULT_CHART_PALETTE.positive);
  const danger = pick("--danger", DEFAULT_CHART_PALETTE.danger);
  const neutral = pick("--chart-neutral", DEFAULT_CHART_PALETTE.neutral);
  const series = DEFAULT_CHART_PALETTE.series.map((fallback, idx) =>
    pick(`--chart-${idx + 1}`, fallback),
  );
  return {
    ink,
    inkSecondary,
    line,
    accent,
    positive,
    danger,
    neutral,
    series,
  };
}

export function ChartJsChart({
  model,
  heightClassName = "h-56",
  showLegend,
}: ChartJsChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<ChartInstance | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const generationRef = useRef(0);
  const [ready, setReady] = useState(false);
  const [tableOpen, setTableOpen] = useState(false);
  const tableId = useId();
  const summaryId = useId();

  const adapter = useMemo(
    () => CHART_ADAPTER_REGISTRY[model.kind],
    [model.kind],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const generation = ++generationRef.current;
    let cancelled = false;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const palette = readPaletteFromElement(container);
    const config = adapter.buildConfig(model, {
      palette,
      reducedMotion,
      showLegend,
    });

    async function applyChart() {
      const {
        BarController,
        BarElement,
        CategoryScale,
        Chart,
        Filler,
        Legend,
        LinearScale,
        LineController,
        LineElement,
        PointElement,
        Tooltip,
      } = await import("chart.js");
      Chart.register(
        BarController,
        LineController,
        CategoryScale,
        LinearScale,
        BarElement,
        PointElement,
        LineElement,
        Tooltip,
        Legend,
        Filler,
      );
      if (
        cancelled ||
        generation !== generationRef.current ||
        !canvasRef.current
      ) {
        return;
      }
      const existing = chartRef.current;

      if (existing) {
        const existingType = (existing.config as { type?: string }).type;
        if (existingType === config.type) {
          existing.data = config.data;
          existing.options = config.options ?? {};
          existing.update(reducedMotion ? "none" : undefined);
          setReady(true);
          return;
        }
        chartRef.current = null;
        existing.destroy();
      }

      if (generation !== generationRef.current || cancelled) return;
      chartRef.current = new Chart(canvasRef.current, config);
      setReady(true);
    }

    void applyChart().catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [adapter, model, showLegend]);

  useEffect(() => {
    return () => {
      generationRef.current += 1;
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, []);

  return (
    <div ref={containerRef} className="space-y-3">
      <div className={`relative w-full ${heightClassName}`}>
        {!ready && (
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-lg bg-surface-sunken"
          />
        )}
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={model.title}
          aria-describedby={summaryId}
          className="h-full w-full"
        />
      </div>

      <div className="flex items-center justify-end gap-2 text-xs text-ink-secondary">
        <p id={summaryId} className="sr-only">
          {model.summaryText}
        </p>
        <button
          type="button"
          aria-expanded={tableOpen}
          aria-controls={tableId}
          onClick={() => setTableOpen((prev) => !prev)}
          className="shrink-0 rounded-lg px-2 py-1 font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
        >
          {tableOpen ? "Sembunyikan data" : "Lihat data"}
        </button>
      </div>

      {tableOpen && (
        <div
          id={tableId}
          className="overflow-x-auto rounded-lg border border-line"
        >
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-surface-warm">
                {model.tableColumns.map((col) => (
                  <th
                    key={col}
                    scope="col"
                    className="px-3 py-2 font-medium text-ink-secondary"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {model.tableRows.map((row, rowIdx) => (
                <tr
                  key={`row-${rowIdx}`}
                  className="border-b border-line last:border-b-0"
                >
                  {row.map((cell, cellIdx) => (
                    <td
                      key={`cell-${rowIdx}-${cellIdx}`}
                      className={`px-3 py-2 tabular-nums ${
                        cellIdx === 0 ? "font-medium text-ink" : "text-ink-secondary"
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
