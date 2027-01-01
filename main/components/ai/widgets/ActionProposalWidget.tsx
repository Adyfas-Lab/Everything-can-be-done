"use client";

import { useId, useState } from "react";
import type { ActionProposalWidgetProps } from "@/lib/ai-ui/schemas";
import type { PendingAction } from "@/lib/analysis/types";
import { WidgetCardShell } from "./WidgetState";

function statusStyle(status: PendingAction["status"]): {
  dot: string;
  label: string;
} {
  switch (status) {
    case "diterapkan":
      return { dot: "bg-positive", label: "Diterapkan" };
    case "ditolak":
      return { dot: "bg-danger", label: "Ditolak" };
    case "dibatalkan":
      return { dot: "bg-ink-muted", label: "Dibatalkan" };
    default:
      return { dot: "bg-warning", label: "Diusulkan" };
  }
}

function humanizeKey(key: string): string {
  return key.replaceAll("_", " ");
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
  const editInputPrefix = useId();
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
    if (
      typeof orig === "number" &&
      (!Number.isFinite(parsedVal) || (parsedVal as number) <= 0)
    ) {
      return;
    }
    onDecide(item.id, "ubah", {
      ...item.parameter,
      [editKey]: parsedVal,
    });
    setEditingId(null);
  }

  const pendingCount = items.filter((i) => i.status === "diusulkan").length;

  return (
    <WidgetCardShell
      title={title}
      subtitle={subtitle}
      loading={loading}
      error={error}
      empty={items.length === 0}
      emptyMessage="Belum ada usulan tindakan yang menunggu persetujuan."
      badge={
        items.length > 0 ? (
          <span className="text-xs font-normal text-ink-muted">
            {pendingCount} menunggu
          </span>
        ) : null
      }
    >
      <div className="divide-y divide-line">
        {items.map((item) => {
          const isPending = item.status === "diusulkan";
          const isBusy = busyActionId === item.id;
          const isEditing = editingId === item.id;
          const status = statusStyle(item.status);

          return (
            <div key={item.id} className="py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm leading-snug font-medium text-ink">
                    {item.preview}
                  </div>
                  <div className="mt-1 text-xs font-normal text-ink-secondary">
                    Target:{" "}
                    <span className="font-medium text-ink">
                      {item.target}
                    </span>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-normal text-ink-secondary">
                  <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
                  {status.label}
                </span>
              </div>

              <p className="mt-2.5 text-xs leading-relaxed font-normal text-ink-secondary">
                {item.alasan}
              </p>

              {Object.keys(item.bukti).length > 0 && (
                <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                  {Object.entries(item.bukti).map(([k, v]) => (
                    <div key={k} className="inline-flex gap-1">
                      <dt className="text-ink-muted">{humanizeKey(k)}</dt>
                      <dd className="font-medium text-ink">{String(v)}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {isEditing && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <label
                    htmlFor={`${editInputPrefix}-${item.id}`}
                    className="text-xs font-medium text-ink-secondary"
                  >
                    {humanizeKey(editKey)}
                  </label>
                  <input
                    id={`${editInputPrefix}-${item.id}`}
                    type="text"
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-hover"
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => submitEdit(item)}
                    className="inline-flex h-8 items-center rounded-lg bg-accent-hover px-3 text-xs font-medium text-white transition-colors hover:bg-accent-strong disabled:opacity-50"
                  >
                    Simpan
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="inline-flex h-8 items-center rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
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
                    className="inline-flex h-8 items-center rounded-lg bg-accent-hover px-3 text-xs font-medium text-white transition-colors hover:bg-accent-strong disabled:opacity-50"
                  >
                    {isBusy ? "Memproses" : "Setuju"}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => openEdit(item)}
                    className="inline-flex h-8 items-center rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-50"
                  >
                    Ubah
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onDecide(item.id, "tolak")}
                    className="inline-flex h-8 items-center rounded-lg border border-line bg-surface px-3 text-xs font-medium text-danger transition-colors hover:bg-danger-soft disabled:opacity-50"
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
