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
    <div className="rounded-[12px] border border-amber-200 bg-amber-50/75 p-3">
      <div className="text-[9px] font-extrabold tracking-[0.08em] text-amber-800 uppercase">
        Persetujuan Diperlukan
      </div>
      <p className="mt-1 text-[11px] font-bold text-[#1d2530]">
        {approval.preview || `Usulan tindakan untuk ${approval.target ?? "-"}`}
      </p>
      {approval.alasan && (
        <p className="mt-0.5 text-[10px] text-[#5e646e]">{approval.alasan}</p>
      )}

      {editing && firstEntry && (
        <div className="mt-2 flex items-center gap-1.5">
          <input
            type="text"
            value={editVal}
            onChange={(e) => setEditVal(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px] outline-none"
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
            className="rounded-lg bg-[#4285f4] px-2.5 py-1 text-[10px] font-semibold text-white"
          >
            Simpan
          </button>
        </div>
      )}

      {!editing && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onDecide({ decision: "setuju" })}
            className="rounded-lg bg-[#168757] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#127149] disabled:opacity-50"
          >
            Setuju
          </button>
          {firstEntry && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setEditing(true)}
              className="rounded-lg border border-[#d6dde8] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#334050] hover:bg-[#f5f7fa] disabled:opacity-50"
            >
              Ubah
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => onDecide({ decision: "tolak" })}
            className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
          >
            Tolak
          </button>
        </div>
      )}
    </div>
  );
}
