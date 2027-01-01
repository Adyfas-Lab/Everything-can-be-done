"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { formatMetricValue } from "@/lib/ai-ui/format";
import type { DataTableColumn, DataTableProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

const idCollator = new Intl.Collator("id");

function isNumericColumn(col: DataTableColumn): boolean {
  return col.format === "rupiah" || col.format === "persen" || col.format === "angka";
}

function renderCellValue(
  raw: string | number | undefined,
  col: DataTableColumn,
) {
  if (raw === undefined || raw === null || raw === "") {
    return <span className="text-ink-muted">-</span>;
  }

  if (col.format === "rupiah" && typeof raw === "number") {
    return (
      <span
        className={`font-medium tabular-nums ${
          raw < 0 ? "text-danger" : "text-ink"
        }`}
      >
        {formatMetricValue(raw, "rupiah")}
      </span>
    );
  }

  if (col.format === "persen" && typeof raw === "number") {
    return (
      <span className="font-medium tabular-nums text-ink">
        {formatMetricValue(raw, "persen")}
      </span>
    );
  }

  if (col.format === "angka" && typeof raw === "number") {
    return (
      <span className="font-medium tabular-nums text-ink">
        {formatMetricValue(raw, "angka")}
      </span>
    );
  }

  if (col.format === "badge") {
    const label = String(raw);
    const lower = label.toLowerCase();
    const dot =
      lower.includes("rugi") ||
      lower.includes("potongan_lebih_besar") ||
      lower.includes("kritis") ||
      lower.includes("tinggi")
        ? "bg-danger"
        : lower.includes("tipis") ||
            lower.includes("belum_cair") ||
            lower.includes("waspada") ||
            lower.includes("sedang")
          ? "bg-warning"
          : lower.includes("sehat") || lower.includes("cocok")
            ? "bg-positive"
            : "bg-ink-muted";

    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-normal text-ink-secondary">
        <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
        {label.replaceAll("_", " ")}
      </span>
    );
  }

  return <span className="font-normal text-ink">{String(raw)}</span>;
}

export function DataTable({
  title,
  subtitle,
  columns,
  rows,
  maxRows = 8,
  loading,
  error,
}: DataTableProps) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [showAll, setShowAll] = useState(false);

  const filteredAndSorted = useMemo(() => {
    const clean = query.trim().toLowerCase();
    const filtered = clean
      ? rows.filter((row) =>
          columns.some((col) =>
            String(row[col.key] ?? "")
              .toLowerCase()
              .includes(clean),
          ),
        )
      : rows;

    if (!sortKey) return filtered;

    return [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === "number" && typeof bv === "number") {
        return sortDir === "asc" ? av - bv : bv - av;
      }
      const as = String(av ?? "");
      const bs = String(bv ?? "");
      return sortDir === "asc"
        ? idCollator.compare(as, bs)
        : idCollator.compare(bs, as);
    });
  }, [rows, columns, query, sortKey, sortDir]);

  const visibleRows = showAll
    ? filteredAndSorted
    : filteredAndSorted.slice(0, maxRows);

  function toggleSort(key: string) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  }

  const sortedColumn = sortKey
    ? columns.find((col) => col.key === sortKey)
    : undefined;
  const sortAnnouncement = sortedColumn
    ? `Tabel ${title} diurutkan berdasarkan ${sortedColumn.label}, ${
        sortDir === "asc" ? "naik" : "turun"
      }.`
    : "";

  return (
    <WidgetCardShell
      title={title}
      subtitle={subtitle ?? `${rows.length} baris data`}
      loading={loading}
      error={error}
      empty={columns.length === 0 || rows.length === 0}
      emptyMessage="Belum ada baris data untuk tabel ini."
      badge={
        rows.length > 3 ? (
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari baris"
            aria-label={`Cari di tabel ${title}`}
            className="h-8 w-40 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-hover"
          />
        ) : null
      }
    >
      <div role="status" aria-live="polite" className="sr-only">
        {sortAnnouncement}
      </div>
      <div
        role="region"
        tabIndex={0}
        aria-label={`Tabel ${title}`}
        className="overflow-x-auto rounded-lg border border-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-hover"
      >
        <table className="w-full border-collapse text-left text-xs">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b border-line bg-surface-warm text-xs font-medium text-ink-secondary">
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                const numeric = isNumericColumn(col);
                const ariaSort = isSorted
                  ? sortDir === "asc"
                    ? "ascending"
                    : "descending"
                  : "none";
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={ariaSort}
                    className={`px-3 py-2 font-medium whitespace-nowrap ${
                      numeric ? "text-right" : "text-left"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(col.key)}
                      className={`inline-flex items-center gap-1 font-medium transition-colors hover:text-ink ${
                        numeric ? "flex-row-reverse" : ""
                      }`}
                    >
                      <span>{col.label}</span>
                      {isSorted &&
                        (sortDir === "asc" ? (
                          <ArrowUp
                            className="h-4 w-4"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                        ) : (
                          <ArrowDown
                            className="h-4 w-4"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                        ))}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visibleRows.map((row, idx) => (
              <tr
                key={`${String(row[columns[0]?.key] ?? idx)}-${idx}`}
                className="transition-colors hover:bg-surface-warm"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-3 py-2.5 align-middle whitespace-nowrap ${
                      isNumericColumn(col) ? "text-right" : "text-left"
                    }`}
                  >
                    {renderCellValue(row[col.key], col)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {filteredAndSorted.length === 0 && rows.length > 0 && (
        <p className="mt-3 text-center text-xs text-ink-secondary">
          Tidak ada baris yang cocok dengan &ldquo;{query}&rdquo;.
        </p>
      )}

      {filteredAndSorted.length > maxRows && (
        <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs text-ink-secondary">
          <span>
            Menampilkan {visibleRows.length} dari {filteredAndSorted.length}{" "}
            baris
          </span>
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="font-medium text-accent-hover transition-colors hover:text-ink"
          >
            {showAll ? "Tampilkan lebih sedikit" : "Tampilkan semua"}
          </button>
        </div>
      )}
    </WidgetCardShell>
  );
}
