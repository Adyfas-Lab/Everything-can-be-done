"use client";

import { useState } from "react";

export type ApprovalInterruptData = {
  action_id?: string;
  jenis?: string;
  target?: string;
  preview?: string;
  parameter?: Record<string, string | number>;
  alasan?: string;
};

type ApprovalCardProps = {
  approval: ApprovalInterruptData;
  disabled?: boolean;
  onDecide: (payload: {
    decision: "setuju" | "ubah" | "tolak";
    parameter_final?: Record<string, string | number>;
    catatan?: string;
  }) => void | Promise<void>;
};

export function ApprovalCard({
  approval,
  disabled = false,
  onDecide,
}: ApprovalCardProps) {
  const [editing, setEditing] = useState(false);
  const firstEntry = Object.entries(approval.parameter ?? {})[0];
  const [editVal, setEditVal] = useState(
    firstEntry ? String(firstEntry[1]) : "",
  );

  return (
    <div className="rounded-xl border border-warning/25 bg-warning-soft p-3">
      <div className="text-xs font-medium text-warning">
        Persetujuan diperlukan
      </div>
      <p className="mt-1 text-[13px] leading-snug font-medium text-ink">
        {approval.preview || `Usulan tindakan untuk ${approval.target ?? "-"}`}
      </p>
      {approval.alasan && (
        <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
          {approval.alasan}
        </p>
      )}

      {editing && firstEntry && (
        <div className="mt-3 flex items-center gap-1.5">
          <input
            type="text"
            value={editVal}
            onChange={(e) => setEditVal(e.target.value)}
            className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/15"
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              const orig = firstEntry[1];
              const parsed =
                typeof orig === "number" ? Number(editVal) : editVal.trim();
              void onDecide({
                decision: "ubah",
                parameter_final: {
                  ...(approval.parameter ?? {}),
                  [firstEntry[0]]: parsed,
                },
              });
              setEditing(false);
            }}
            className="h-8 rounded-lg bg-accent px-3 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            Simpan
          </button>
        </div>
      )}

      {!editing && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onDecide({ decision: "setuju" })}
            className="h-8 rounded-lg bg-accent px-3 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            Setuju
          </button>
          {firstEntry && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setEditing(true)}
              className="h-8 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-50"
            >
              Ubah
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => onDecide({ decision: "tolak" })}
            className="h-8 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-danger transition-colors hover:bg-danger-soft disabled:opacity-50"
          >
            Tolak
          </button>
        </div>
      )}
    </div>
  );
}
