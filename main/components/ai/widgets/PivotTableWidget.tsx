"use client";

import { formatMetricValue } from "@/lib/ai-ui/format";
import type { PivotTableWidgetProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

export function PivotTableWidget({
  title,
  subtitle,
  rowLabel = "Dimensi",
  columns,
  rows,
  unit = "angka",
  showTotals = true,
  loading,
  error,
}: PivotTableWidgetProps) {
  const isEmpty = rows.length === 0 || columns.length === 0;
  const allValues = rows.flatMap((r) =>
    columns.map((c) => r.values[c]).filter((v): v is number => typeof v === "number" && Number.isFinite(v)),
  );
  const maxAbs = Math.max(1, ...allValues.map((v) => Math.abs(v)));

  const columnTotals = columns.map((col) =>
    rows.reduce((sum, r) => {
      const val = r.values[col];
      return sum + (typeof val === "number" && Number.isFinite(val) ? val : 0);
    }, 0),
  );
  const grandTotal = columnTotals.reduce((sum, v) => sum + v, 0);

  return (
    <WidgetCardShell
      title={title}
      subtitle={subtitle}
      loading={loading}
      error={error}
      empty={isEmpty}
      emptyMessage="Belum ada data cross-tab untuk pivot table."
    >
      <div
        role="region"
        tabIndex={0}
        aria-label={`Pivot tabel ${title}`}
        className="overflow-x-auto rounded-lg border border-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-hover"
      >
        <table className="w-full text-left text-xs">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b border-line bg-surface-warm">
              <th scope="col" className="px-3 py-2 font-medium text-ink-secondary">
                {rowLabel}
              </th>
              {columns.map((col) => (
                <th
                  key={col}
                  scope="col"
                  className="px-3 py-2 text-right font-medium text-ink-secondary"
                >
                  {col}
                </th>
              ))}
              {showTotals && (
                <th
                  scope="col"
                  className="px-3 py-2 text-right font-medium text-ink"
                >
                  Total
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => {
              const rowTotal = columns.reduce((sum, col) => {
                const v = row.values[col];
                return sum + (typeof v === "number" && Number.isFinite(v) ? v : 0);
              }, 0);
              return (
                <tr
                  key={`${row.rowKey}-${rIdx}`}
                  className="border-b border-line last:border-b-0"
                >
                  <th
                    scope="row"
                    className="px-3 py-2 font-medium text-ink"
                  >
                    {row.rowKey}
                  </th>
                  {columns.map((col) => {
                    const val = row.values[col];
                    const intensity =
                      typeof val === "number" && Number.isFinite(val) && val >= 0
                        ? Math.min(0.1, (val / maxAbs) * 0.1)
                        : 0;
                    return (
                      <td
                        key={`${row.rowKey}-${col}`}
                        className={`px-3 py-2 text-right tabular-nums ${
                          typeof val === "number" && val < 0
                            ? "text-danger"
                            : "text-ink"
                        }`}
                        style={
                          intensity > 0
                            ? { backgroundColor: `rgba(66, 133, 244, ${intensity})` }
                            : undefined
                        }
                      >
                        {typeof val === "number" && Number.isFinite(val)
                          ? formatMetricValue(val, unit)
                          : "-"}
                      </td>
                    );
                  })}
                  {showTotals && (
                    <td className="px-3 py-2 text-right font-medium tabular-nums text-ink">
                      {formatMetricValue(rowTotal, unit)}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
          {showTotals && (
            <tfoot>
              <tr className="border-t-2 border-line-strong bg-surface-warm">
                <th scope="row" className="px-3 py-2 font-semibold text-ink">
                  Subtotal
                </th>
                {columnTotals.map((total, idx) => (
                  <td
                    key={`tot-${columns[idx]}`}
                    className="px-3 py-2 text-right font-semibold tabular-nums text-ink"
                  >
                    {formatMetricValue(total, unit)}
                  </td>
                ))}
                <td className="px-3 py-2 text-right font-semibold tabular-nums text-ink">
                  {formatMetricValue(grandTotal, unit)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </WidgetCardShell>
  );
}
