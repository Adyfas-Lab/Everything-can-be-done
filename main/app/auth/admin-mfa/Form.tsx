"use client";
import { useActionState } from "react";
import Image from "next/image";
import { verifyOwner } from "./actions";
export function Form({ registered }: { registered: boolean }) {
  const [state, action, pending] = useActionState(verifyOwner, {});
  const enter = registered || state.id;
  return (
    <form action={action} className="space-y-4">
      <p className="text-sm text-slate-600">
        {registered
          ? "Masukkan kode dari aplikasi autentikator Anda."
          : state.qr
            ? "Pindai QR ini dengan aplikasi autentikator, lalu masukkan kode yang muncul. Jangan bagikan QR ini."
            : "Hubungkan aplikasi autentikator untuk melindungi akses admin."}
      </p>
      {state.qr && (
        <Image
          unoptimized
          className="mx-auto"
          src={state.qr}
          alt="QR pendaftaran autentikator Athena"
          width={210}
          height={210}
        />
      )}
      {enter && (
        <input
          name="code"
          aria-label="Kode autentikator"
          placeholder="000000"
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          className="w-full rounded-xl border p-3 text-center text-xl tracking-[0.4em]"
        />
      )}
      {state.error && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}
      <button
        disabled={pending}
        className="w-full rounded-xl bg-blue-600 py-3 font-medium text-white disabled:opacity-50"
      >
        {pending
          ? "Memproses…"
          : enter
            ? "Verifikasi dan masuk"
            : "Tampilkan kode QR"}
      </button>
    </form>
  );
}
