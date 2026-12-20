"use client";

import { useMemo, useState } from "react";
import { formatMetricValue } from "@/lib/ai-ui/format";
import type { DataTableColumn, DataTableProps } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

function renderCellValue(
  raw: string | number | undefined,
  col: DataTableColumn,
) {
  if (raw === undefined || raw === null || raw === "") {
    return <span className="text-[#646d7a]">-</span>;
  }

  if (col.format === "rupiah" && typeof raw === "number") {
    return (
      <span
        className={`font-medium tabular-nums ${
          raw < 0 ? "text-rose-600" : "text-[#252d38]"
        }`}
      >
        {formatMetricValue(raw, "rupiah")}
      </span>
    );
  }

  if (col.format === "persen" && typeof raw === "number") {
    return (
      <span className="font-medium tabular-nums text-[#252d38]">
        {formatMetricValue(raw, "persen")}
      </span>
    );
  }

  if (col.format === "angka" && typeof raw === "number") {
    return (
      <span className="font-medium tabular-nums text-[#252d38]">
        {formatMetricValue(raw, "angka")}
      </span>
    );
  }

  if (col.format === "badge") {
    const label = String(raw);
    const lower = label.toLowerCase();
    const badgeClass =
      lower.includes("rugi") ||
      lower.includes("potongan_lebih_besar") ||
      lower.includes("kritis") ||
      lower.includes("tinggi")
        ? "border-rose-200 bg-rose-50 text-rose-700"
        : lower.includes("tipis") ||
            lower.includes("belum_cair") ||
            lower.includes("waspada") ||
            lower.includes("sedang")
          ? "border-amber-200 bg-amber-50 text-amber-700"
          : lower.includes("sehat") || lower.includes("cocok")
            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
            : "border-slate-200 bg-slate-100 text-slate-700";

    return (
      <span
        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${badgeClass}`}
      >
        {label.replaceAll("_", " ")}
      </span>
    );
  }

  return <span className="font-normal text-[#17191c]">{String(raw)}</span>;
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
        ? as.localeCompare(bs, "id")
        : bs.localeCompare(as, "id");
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
            placeholder="Filter tampilan..."
            aria-label={`Filter tabel ${title}`}
            className="w-40 rounded-lg border border-[#d6dde8] bg-[#f8fafc] px-2.5 py-1 text-[12px] text-[#17191c] placeholder-[#646d7a] focus:border-[#2868d7] focus:bg-white focus:ring-2 focus:ring-[#2868d7]/25"
          />
        ) : null
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-[#edf1f6] text-[11.5px] font-medium text-[#646d7a]">
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                return (
                  <th key={col.key} className="px-2.5 py-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort(col.key)}
                      className="inline-flex items-center gap-1 font-medium hover:text-[#17191c]"
                    >
                      <span>{col.label}</span>
                      {isSorted && (
                        <span className="text-[#4285f4]">
                          {sortDir === "asc" ? "↑" : "↓"}
                        </span>
                      )}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f3f5f8]">
            {visibleRows.map((row, idx) => (
              <tr
                key={`${String(row[columns[0]?.key] ?? idx)}-${idx}`}
                className="transition hover:bg-[#f8fafd]"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className="px-2.5 py-2.5 align-middle whitespace-nowrap"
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
        <p className="mt-3 text-center text-[12px] text-[#646d7a]">
          Tidak ada baris yang cocok dengan filter &ldquo;{query}&rdquo;.
        </p>
      )}

      {filteredAndSorted.length > maxRows && (
        <div className="mt-3 flex items-center justify-between border-t border-[#f1f4f8] pt-2.5 text-[11.5px] text-[#646d7a]">
          <span>
            Menampilkan {visibleRows.length} dari {filteredAndSorted.length} baris
          </span>
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="font-semibold text-[#316ad8] hover:underline"
          >
            {showAll ? "Ringkas tampilan" : "Tampilkan semua"}
          </button>
        </div>
      )}
    </WidgetCardShell>
  );
}
