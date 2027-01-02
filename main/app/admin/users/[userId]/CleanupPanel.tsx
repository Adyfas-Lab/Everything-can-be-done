"use client";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import type { CleanupPreview } from "@/lib/db/services/user-cleanup";
import { cleanupAction } from "./cleanup";

export function CleanupPanel({
  id,
  preview,
}: {
  id: string;
  preview: CleanupPreview;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [operation, setOperation] = useState<"data" | "account">(
    preview.pending ?? "data",
  );
  const [phrase, setPhrase] = useState("");
  const [message, submit, busy] = useActionState(cleanupAction, "");
  if (preview.bulk)
    return (
      <Link href="/admin/database" className="text-blue-700">
        Lanjutkan pembersihan massal di Basis data
      </Link>
    );
  const account = operation === "account";
  const required = account ? preview.email : "HAPUS DATA";
  const counts = preview.impact;
  function open(kind: "data" | "account") {
    dialog.current?.querySelector("form")?.reset();
    setOperation(kind);
    setPhrase("");
    dialog.current?.showModal();
  }
  const button =
    "rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50";
  return (
    <section className="space-y-4 rounded-xl border border-red-200 p-5">
      <h2 className="flex items-center gap-2 font-semibold text-red-800">
        <AlertTriangle size={18} />
        Penghapusan permanen
      </h2>
      <p className="text-sm text-slate-600">
        {preview.pending
          ? "Akses dihentikan sementara. Proses belum selesai pada tahap " +
            ({
              memory: "pembersihan memori AI",
              storage: "penghapusan berkas",
              auth: "penghapusan identitas login",
            }[preview.stage ?? ""] ?? "pembersihan") +
            ". Lanjutkan untuk menyelesaikannya."
          : preview.busy
            ? "Analisis atau pemakaian token masih diproses. Muat ulang setelah selesai."
            : "Pembersihan data menyisakan akun, kuota, dan workspace kosong. Penghapusan akun juga menghapus profil serta akses login."}
      </p>
      <div className="flex flex-wrap gap-3">
        {preview.pending ? (
          <button
            disabled={busy}
            className={button}
            onClick={() => open(preview.pending!)}
          >
            Lanjutkan{" "}
            {preview.pending === "data"
              ? "pembersihan data"
              : "penghapusan akun"}
          </button>
        ) : (
          <>
            <button
              className={button}
              disabled={busy || preview.busy}
              onClick={() => open("data")}
            >
              Hapus data kerja
            </button>
            <button
              className={button}
              disabled={busy || preview.busy}
              onClick={() => open("account")}
            >
              Hapus akun permanen
            </button>
          </>
        )}
      </div>
      <p role="status" className="text-sm">
        {busy ? "Sedang memproses…" : message}
      </p>
      <dialog
        ref={dialog}
        aria-labelledby="cleanup-title"
        className="fixed inset-0 m-auto max-h-[90dvh] w-[min(92vw,30rem)] overflow-auto rounded-2xl p-6 text-slate-900 backdrop:bg-slate-950/50"
      >
        <form
          key={operation + preview.revision}
          action={(data) => {
            submit(data);
            dialog.current?.close();
          }}
          className="grid gap-4 text-sm"
        >
          <h3 id="cleanup-title" className="text-lg font-semibold">
            {account ? "Hapus akun permanen" : "Hapus data kerja"}
          </h3>
          <p className="break-all font-semibold">{preview.email}</p>
          <p>
            {preview.pending
              ? "Dampak awal proses ini"
              : "Data yang akan dihapus"}{" "}
            termasuk seluruh isi workspace, memori AI, pengaturan biaya, dan
            riwayat pemulihan.
          </p>
          <dl className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3">
            {Object.entries({
              Percakapan: counts.threads,
              Pesan: counts.messages,
              Kanvas: counts.canvases,
              Komponen: counts.canvas_components,
              Dataset: counts.datasets,
              Berkas: counts.files,
              "Objek penyimpanan": counts.objects,
              Produk: counts.products,
              Formulir: counts.canvas_forms,
              Analisis: counts.agent_runs,
            }).map(([label, count]) => (
              <div key={label}>
                <dt className="text-xs text-slate-600">{label}</dt>
                <dd className="font-semibold">
                  {count.toLocaleString("id-ID")}
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-red-800">
            {account
              ? "Profil dan identitas login juga akan dihapus. Statistik agregat serta metadata audit anonim tetap disimpan."
              : "Pengguna harus masuk kembali. Akun, kuota, dan statistik tetap tersedia."}{" "}
            Tindakan ini tidak dapat dibatalkan.
          </p>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="revision" value={preview.revision} />
          <input type="hidden" name="operation" value={operation} />
          <label>
            Alasan
            <select
              name="reason"
              required
              defaultValue=""
              className="mt-1 w-full rounded-lg border border-slate-300 p-2"
            >
              <option value="" disabled>
                Pilih alasan
              </option>
              <option value="request">Permintaan pengguna</option>
              <option value="privacy">Privasi</option>
              <option value="maintenance">Pemeliharaan</option>
              <option value="abuse">Penyalahgunaan</option>
            </select>
          </label>
          <label className="break-all">
            Ketik <strong>{required}</strong>
            <input
              required
              autoComplete="off"
              name="phrase"
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 p-2"
            />
          </label>
          <label>
            Kode autentikator admin terbaru
            <input
              name="code"
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              required
              maxLength={6}
              className="mt-1 w-full rounded-lg border border-slate-300 p-2"
            />
          </label>
          <div className="flex justify-end gap-4">
            <button type="button" onClick={() => dialog.current?.close()}>
              Batal
            </button>
            <button
              disabled={phrase !== required || busy}
              className="flex items-center gap-2 rounded-lg bg-red-700 px-4 py-2.5 text-white disabled:opacity-40"
            >
              <Trash2 size={16} />
              {account ? "Hapus akun" : "Hapus data"}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
