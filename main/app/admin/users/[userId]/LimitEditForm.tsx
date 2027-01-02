"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import type { AdminLimitValues } from "@/lib/db/services/admin";
import { updateUserLimitsAction, type UpdateLimitsState } from "./actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-[#2563eb] px-5 text-sm font-medium text-white hover:bg-[#1d4ed8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563eb] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? "Menyimpan perubahan..." : "Simpan limit akun"}
    </button>
  );
}

export function LimitEditForm({
  userId,
  initialLimits,
  isSelf,
}: {
  userId: string;
  initialLimits: AdminLimitValues;
  isSelf: boolean;
}) {
  const [state, formAction] = useActionState<
    UpdateLimitsState | null,
    FormData
  >(updateUserLimitsAction, null);
  const [unlimited, setUnlimited] = useState(!!initialLimits.unlimited);
  const [isActive, setIsActive] = useState(initialLimits.is_active);
  const [dailyTokens, setDailyTokens] = useState(
    String(initialLimits.daily_tokens),
  );
  const [monthlyTokens, setMonthlyTokens] = useState(
    String(initialLimits.monthly_tokens),
  );
  const [dailyRuns, setDailyRuns] = useState(String(initialLimits.daily_runs));
  const [maxOutputTokens, setMaxOutputTokens] = useState(
    String(initialLimits.max_output_tokens),
  );
  const [reason, setReason] = useState("");
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state && !state.ok && summaryRef.current) {
      summaryRef.current.focus();
    }
  }, [state]);

  const fieldErrors = state && !state.ok ? (state.fieldErrors ?? {}) : {};

  return (
    <form
      action={formAction}
      className="space-y-5 rounded-md border border-[#e2e8f0] bg-white p-5 sm:p-6"
      noValidate
    >
      <input type="hidden" name="userId" value={userId} />
      <input
        type="hidden"
        name="is_active"
        value={isActive ? "true" : "false"}
      />

      <div>
        <h2 className="text-base font-semibold text-[#18181b]">
          Ubah Limit Akun
        </h2>
        <p className="mt-1 text-sm text-[#52525b]">
          Perubahan berlaku pada panggilan model berikutnya dan tercatat di
          riwayat audit. Pada kuota terbatas, nilai 0 memblokir pemakaian.
        </p>
      </div>

      {state && state.ok && (
        <div
          role="status"
          className="rounded-md border border-[#99f6e4] bg-[#f0fdfa] px-4 py-3 text-sm font-medium text-[#1d4ed8]"
        >
          {state.message}
        </div>
      )}

      {state && !state.ok && (
        <div
          ref={summaryRef}
          tabIndex={-1}
          role="alert"
          className="rounded-md border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-sm text-[#991b1b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#991b1b]"
        >
          <p className="font-medium">{state.message}</p>
        </div>
      )}

      <label className="flex items-start gap-3 rounded-lg bg-blue-50 p-4 text-sm">
        <input
          type="checkbox"
          name="unlimited"
          value="true"
          checked={unlimited}
          onChange={(e) => setUnlimited(e.target.checked)}
          className="mt-1 size-4 accent-blue-600"
        />
        <span>
          <strong>Tanpa batas kuota</strong>
          <br />
          Abaikan batas token harian, bulanan, dan jumlah permintaan. Batas
          output per jawaban tetap berlaku dan pemakaian tetap dicatat.
        </span>
      </label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="daily_tokens"
            className="block text-sm font-medium text-[#18181b]"
          >
            Limit token harian (WIB)
          </label>
          <input
            id="daily_tokens"
            name="daily_tokens"
            type="number"
            min={0}
            max={1_000_000_000}
            step={1}
            required
            value={dailyTokens}
            onChange={(e) => setDailyTokens(e.target.value)}
            aria-invalid={Boolean(fieldErrors.daily_tokens)}
            aria-describedby={
              fieldErrors.daily_tokens ? "err-daily_tokens" : undefined
            }
            className="mt-1.5 min-h-[44px] w-full rounded-md border border-[#cbd5e1] bg-white px-3 text-sm tabular-nums text-[#18181b] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2563eb]"
          />
          {fieldErrors.daily_tokens && (
            <p id="err-daily_tokens" className="mt-1 text-xs text-[#991b1b]">
              {fieldErrors.daily_tokens}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="monthly_tokens"
            className="block text-sm font-medium text-[#18181b]"
          >
            Limit token bulanan (WIB)
          </label>
          <input
            id="monthly_tokens"
            name="monthly_tokens"
            type="number"
            min={0}
            max={1_000_000_000}
            step={1}
            required
            value={monthlyTokens}
            onChange={(e) => setMonthlyTokens(e.target.value)}
            aria-invalid={Boolean(fieldErrors.monthly_tokens)}
            aria-describedby={
              fieldErrors.monthly_tokens ? "err-monthly_tokens" : undefined
            }
            className="mt-1.5 min-h-[44px] w-full rounded-md border border-[#cbd5e1] bg-white px-3 text-sm tabular-nums text-[#18181b] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2563eb]"
          />
          {fieldErrors.monthly_tokens && (
            <p id="err-monthly_tokens" className="mt-1 text-xs text-[#991b1b]">
              {fieldErrors.monthly_tokens}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="daily_runs"
            className="block text-sm font-medium text-[#18181b]"
          >
            Limit run harian (WIB)
          </label>
          <input
            id="daily_runs"
            name="daily_runs"
            type="number"
            min={0}
            max={1_000_000}
            step={1}
            required
            value={dailyRuns}
            onChange={(e) => setDailyRuns(e.target.value)}
            aria-invalid={Boolean(fieldErrors.daily_runs)}
            aria-describedby={
              fieldErrors.daily_runs ? "err-daily_runs" : undefined
            }
            className="mt-1.5 min-h-[44px] w-full rounded-md border border-[#cbd5e1] bg-white px-3 text-sm tabular-nums text-[#18181b] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2563eb]"
          />
          {fieldErrors.daily_runs && (
            <p id="err-daily_runs" className="mt-1 text-xs text-[#991b1b]">
              {fieldErrors.daily_runs}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="max_output_tokens"
            className="block text-sm font-medium text-[#18181b]"
          >
            Maks token output per panggilan
          </label>
          <input
            id="max_output_tokens"
            name="max_output_tokens"
            type="number"
            min={16}
            max={4096}
            step={1}
            required
            value={maxOutputTokens}
            onChange={(e) => setMaxOutputTokens(e.target.value)}
            aria-invalid={Boolean(fieldErrors.max_output_tokens)}
            aria-describedby={
              fieldErrors.max_output_tokens
                ? "err-max_output_tokens"
                : undefined
            }
            className="mt-1.5 min-h-[44px] w-full rounded-md border border-[#cbd5e1] bg-white px-3 text-sm tabular-nums text-[#18181b] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2563eb]"
          />
          {fieldErrors.max_output_tokens && (
            <p
              id="err-max_output_tokens"
              className="mt-1 text-xs text-[#991b1b]"
            >
              {fieldErrors.max_output_tokens}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-md border border-[#e2e8f0] bg-[#f8fafc] p-3">
        <input
          id="is_active_toggle"
          type="checkbox"
          checked={isActive}
          disabled={isSelf && isActive}
          onChange={(e) => setIsActive(e.target.checked)}
          className="mt-0.5 h-5 w-5 cursor-pointer accent-[#2563eb] disabled:cursor-not-allowed"
        />
        <div>
          <label
            htmlFor="is_active_toggle"
            className="cursor-pointer text-sm font-medium text-[#18181b]"
          >
            Akun aktif
          </label>
          <p className="text-xs text-[#52525b]">
            {isSelf
              ? "Admin tidak dapat menonaktifkan akunnya sendiri."
              : "Saat nonaktif, pengguna kehilangan akses ke workspace dan API sampai akun diaktifkan kembali."}
          </p>
        </div>
      </div>

      <div>
        <label
          htmlFor="reason"
          className="block text-sm font-medium text-[#18181b]"
        >
          Alasan perubahan (opsional)
        </label>
        <textarea
          id="reason"
          name="reason"
          rows={2}
          maxLength={300}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Contoh: Penyesuaian kuota uji coba bulan ini"
          aria-invalid={Boolean(fieldErrors.reason)}
          aria-describedby={fieldErrors.reason ? "err-reason" : undefined}
          className="mt-1.5 w-full rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#18181b] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2563eb]"
        />
        <div className="mt-1 flex items-center justify-between text-xs text-[#52525b]">
          <span>{fieldErrors.reason ?? ""}</span>
          <span className="tabular-nums">{reason.length}/300</span>
        </div>
      </div>

      <label className="block text-sm font-medium">
        Kode autentikator admin
        <input
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          pattern="[0-9]{6}"
          required
          className="mt-2 block rounded-lg border border-slate-300 p-2"
        />
      </label>
      <div className="flex justify-end">
        <SubmitButton />
      </div>
    </form>
  );
}
