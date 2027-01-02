"use client";

import { useActionState, useState } from "react";
import { APP_NAME } from "@/lib/brand";
import { controlAccount } from "./controls";

export function AccountControls({
  id,
  email,
  banned,
}: {
  id: string;
  email: string;
  banned: boolean;
}) {
  const [message, submit, pending] = useActionState(controlAccount, "");
  const [action, select] = useState("");
  const choices = [
    [
      "reset",
      "Reset kuota",
      "Kuota token harian dan bulanan serta jumlah permintaan hari ini akan direset. Statistik tetap tersimpan.",
    ],
    [
      "logout",
      "Keluar semua sesi",
      `Semua sesi lama akan kehilangan akses ke ${APP_NAME} pada permintaan berikutnya. Pengguna dapat masuk kembali.`,
    ],
    banned
      ? [
          "unban",
          "Buka blokir login",
          "Pengguna dapat masuk kembali. Status aktif akun tetap mengikuti pengaturan akses.",
        ]
      : [
          "ban",
          "Blokir login",
          `Semua sesi ${APP_NAME} akan ditolak dan login diblokir selama 100 tahun atau sampai blokir dibuka.`,
        ],
  ];
  return (
    <section className="space-y-4 rounded-xl border border-slate-200 p-5">
      <h2 className="font-semibold">
        Kontrol akun · {banned ? "Login diblokir" : "Login tidak diblokir"}
      </h2>
      <div className="flex flex-wrap gap-3">
        {choices.map(([key, label]) => (
          <button
            key={key}
            disabled={pending}
            onClick={() => select(key)}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-blue-50"
          >
            {label}
          </button>
        ))}
      </div>
      {message && (
        <p role="status" className="text-sm font-medium">
          {message}
        </p>
      )}
      {action && (
        <form
          key={action}
          action={(data) => {
            submit(data);
            select("");
          }}
          className="grid gap-3 rounded-lg bg-slate-50 p-4 text-sm"
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="action" value={action} />
          <strong>
            {choices.find((c) => c[0] === action)?.[1]} · {email}
          </strong>
          <p>{choices.find((c) => c[0] === action)?.[2]}</p>
          <label>
            Alasan
            <input
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2"
              name="reason"
              maxLength={200}
              required
            />
          </label>
          <label>
            Kode autentikator admin
            <input
              className="mt-1 block rounded-lg border border-slate-300 bg-white p-2"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
            />
          </label>
          <div className="flex gap-4">
            <button
              disabled={pending}
              className="rounded-lg bg-blue-700 px-4 py-2 text-white"
            >
              {pending ? "Memproses…" : "Konfirmasi"}
            </button>
            <button disabled={pending} type="button" onClick={() => select("")}>
              Batal
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
