"use client";

import { useState } from "react";
import type { ActionProposalWidgetProps } from "@/lib/ai-ui/schemas";
import type { PendingAction } from "@/lib/analysis/types";
import { WidgetCardShell } from "./WidgetState";

function statusBadge(status: PendingAction["status"]) {
  switch (status) {
    case "diterapkan":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "ditolak":
      return "border-rose-200 bg-rose-50 text-rose-700";
    case "dibatalkan":
      return "border-slate-200 bg-slate-100 text-slate-600";
    default:
      return "border-amber-200 bg-amber-50 text-amber-700";
  }
}

export function ActionProposalWidget({
  title,
  subtitle,
  items,
  onDecide,
  busyActionId,
  loading,
  error,
}: ActionProposalWidgetProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>("");
  const [editKey, setEditKey] = useState<string>("");

  function openEdit(item: PendingAction) {
    const entries = Object.entries(item.parameter);
    const firstNumeric = entries.find(([, val]) => typeof val === "number");
    const targetEntry = firstNumeric ?? entries[0];
    setEditingId(item.id);
    setEditKey(targetEntry?.[0] ?? "nilai");
    setEditValue(String(targetEntry?.[1] ?? ""));
  }

  function submitEdit(item: PendingAction) {
    if (!onDecide || !editKey) return;
    const orig = item.parameter[editKey];
    const parsedVal =
      typeof orig === "number" ? Number(editValue) : editValue.trim();
    if (typeof orig === "number" && (!Number.isFinite(parsedVal) || (parsedVal as number) <= 0)) {
      return;
    }
    onDecide(item.id, "ubah", {
      ...item.parameter,
      [editKey]: parsedVal,
    });
    setEditingId(null);
  }

  return (
    <WidgetCardShell
      title={title}
      subtitle={subtitle ?? "Perubahan hanya diterapkan setelah keputusan Anda"}
      loading={loading}
      error={error}
      empty={items.length === 0}
      emptyMessage="Belum ada usulan tindakan yang menunggu persetujuan."
      badge={
        items.length > 0 ? (
          <span className="rounded-full border border-[#dce6f5] bg-[#edf4ff] px-2 py-0.5 text-[11px] font-medium text-[#2868d7]">
            {items.filter((i) => i.status === "diusulkan").length} menunggu
          </span>
        ) : null
      }
    >
      <div className="space-y-3">
        {items.map((item) => {
          const isPending = item.status === "diusulkan";
          const isBusy = busyActionId === item.id;
          const isEditing = editingId === item.id;

          return (
            <div
              key={item.id}
              className="rounded-xl border border-[#e8edf4] bg-[#fafbfd] p-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[12.5px] leading-[1.4] font-medium text-[#17191c]">
                    {item.preview}
                  </div>
                  <div className="mt-0.5 text-[11px] font-normal text-[#646d7a]">
                    Target: <span className="font-medium text-[#374151]">{item.target}</span>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${statusBadge(
                    item.status,
                  )}`}
                >
                  {item.status}
                </span>
              </div>

              <p className="mt-2 text-[12px] leading-[1.55] font-normal text-[#525d6b]">
                {item.alasan}
              </p>

              {Object.keys(item.bukti).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {Object.entries(item.bukti).map(([k, v]) => (
                    <span
                      key={k}
                      className="rounded-full border border-[#e5e8ed] bg-white px-2.5 py-0.5 text-[11px] font-normal text-[#596371]"
                    >
                      {k}: <span className="font-medium text-[#17191c]">{String(v)}</span>
                    </span>
                  ))}
                </div>
              )}

              {isEditing && (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-[#d6e3f8] bg-white p-2.5">
                  <label className="text-[11px] font-medium text-[#4c5868]">
                    {editKey}:
                  </label>
                  <input
                    type="text"
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    className="min-w-0 flex-1 rounded-md border border-[#d0d8e4] px-2 py-1 text-[12px] text-[#17191c] focus:border-[#2868d7] focus:ring-2 focus:ring-[#2868d7]/25"
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => submitEdit(item)}
                    className="rounded-md bg-[#4285f4] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#2868d7] disabled:opacity-50"
                  >
                    Simpan
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="rounded-md border border-[#e2e7ef] px-2 py-1 text-[11px] font-medium text-[#5b6676] hover:bg-[#f5f7fa]"
                  >
                    Batal
                  </button>
                </div>
              )}

              {isPending && onDecide && !isEditing && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onDecide(item.id, "setuju")}
                    className="rounded-lg bg-[#14704b] px-3 py-1.5 text-[12px] font-medium text-white transition hover:bg-[#0f5c3d] disabled:opacity-50"
                  >
                    {isBusy ? "Memproses..." : "Setuju"}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => openEdit(item)}
                    className="rounded-lg border border-[#d8e1ec] bg-white px-3 py-1.5 text-[12px] font-medium text-[#334050] transition hover:bg-[#f2f6fb] disabled:opacity-50"
                  >
                    Ubah
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onDecide(item.id, "tolak")}
                    className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-[12px] font-medium text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                  >
                    Tolak
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </WidgetCardShell>
  );
}
