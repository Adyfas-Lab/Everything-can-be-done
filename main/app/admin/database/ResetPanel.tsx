"use client";
import { useActionState, useRef } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { APP_NAME } from "@/lib/brand";
import type { ResetPreview } from "@/lib/db/services/user-cleanup";
import { resetAction } from "./actions";

const groups = [
  ["Workspace pengguna", "workspaces"],
  ["Percakapan dan memori AI terkait", "threads"],
  ["Pesan dan jawaban", "messages", "user_answers"],
  ["Analisis dan jejak alat", "agent_runs", "tool_traces"],
  ["Kanvas dan revisi", "canvases", "canvas_revisions"],
  ["Komponen dan koneksi", "canvas_components", "canvas_links"],
  [
    "Formulir, input dan kiriman",
    "canvas_forms",
    "canvas_form_inputs",
    "canvas_form_submissions",
  ],
  ["Dataset dan resep", "datasets", "recipes"],
  [
    "Baris data dan produk",
    "dataset_rows",
    "sales_rows",
    "income_rows",
    "products",
  ],
  ["Draf dan usulan tindakan", "drafts", "pending_actions"],
  [
    "Catatan audit dan keputusan yang dianonimkan",
    "audit_logs",
    "approval_decisions",
  ],
  ["Catatan file dan pemetaan", "files", "file_mappings"],
  ["File di Storage", "objects"],
  ["Tugas pembersihan sebelumnya", "chat_cleanup"],
];
export function ResetPanel({ preview: p }: { preview: ResetPreview }) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [message, action, busy] = useActionState(
    async (prev: string, form: FormData) => {
      const result = await resetAction(prev, form);
      ref.current?.close();
      return result;
    },
    "",
  );
  const phrase = "RESET DATA " + APP_NAME.toUpperCase();
  const title = p.resume ? "Lanjutkan pembersihan" : "Bersihkan data kerja";
  const rows = groups.map(
    ([label, ...keys]) =>
      [label, keys.reduce((n, k) => n + (p.impact[k] ?? 0), 0)] as const,
  );
  const counts = (
    <dl className="divide-y divide-slate-100 text-sm">
      {rows.map(([label, n]) => (
        <div key={label} className="flex justify-between gap-4 py-2">
          <dt className="text-slate-600">{label}</dt>
          <dd className="font-medium tabular-nums">
            {n.toLocaleString("id-ID")}
          </dd>
        </div>
      ))}
    </dl>
  );
  const field =
    "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2";
  const button =
    "rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";
  return (
    <>
      {message && (
        <p role="status" className="rounded-lg bg-slate-100 p-4 text-sm">
          {message}
        </p>
      )}
      <section className="rounded-xl border border-slate-200 p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-semibold">
            {p.resume ? "Dampak saat proses dimulai" : "Pratinjau dampak"}
          </h2>
          <button
            disabled={busy}
            onClick={() => router.refresh()}
            className="flex items-center gap-2 text-sm text-blue-700"
          >
            <RefreshCw size={15} />
            Perbarui
          </button>
        </div>
        {counts}
      </section>
      <section className="space-y-3 rounded-xl border border-red-200 p-5 text-sm">
        <h2 className="flex items-center gap-2 font-semibold text-red-800">
          <TriangleAlert size={18} />
          Pembersihan permanen
        </h2>
        <p>
          {p.resume
            ? "Sisa workspace yang perlu diproses " +
              p.remaining +
              ". Lanjutkan untuk menuntaskan antrean awal."
            : "Semua sesi pengguna terkait akan dicabut. Data yang dihapus tidak dapat dipulihkan."}
        </p>
        {!!p.impact.expired && (
          <p>
            {p.impact.expired} analisis tanpa tanda aktivitas selama satu jam
            dianggap terhenti. Reservasi token kedaluwarsa akan dilepas saat
            reset.
          </p>
        )}
        {p.busy && (
          <p role="alert">
            Analisis, reservasi token atau pembersihan lain masih berlangsung.
            Perbarui setelah proses selesai.
          </p>
        )}
        <button
          className={button}
          disabled={
            busy || p.busy || (!p.resume && !rows.slice(1).some(([, n]) => n))
          }
          onClick={() => {
            ref.current?.querySelector("form")?.reset();
            ref.current?.showModal();
          }}
        >
          {title}
        </button>
      </section>
      <dialog
        ref={ref}
        aria-labelledby="reset-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        className="m-auto max-h-[90dvh] w-[min(92vw,32rem)] rounded-2xl p-6 backdrop:bg-slate-950/40"
      >
        <form action={action} className="space-y-4 text-sm">
          <h2 id="reset-title" className="text-lg font-semibold">
            {title}
          </h2>
          <p>
            {p.resume
              ? "Sisa workspace dalam antrean awal " + p.remaining
              : "Penghapusan permanen akan mencabut sesi di " +
                rows[0][1] +
                " workspace pengguna."}
          </p>
          <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-200 px-3">
            {counts}
          </div>
          <input type="hidden" name="revision" value={p.revision} />
          <label className="block">
            Alasan
            <select
              key={p.revision}
              required
              name="reason"
              defaultValue={p.reason ?? ""}
              className={field}
            >
              <option disabled value="">
                Pilih alasan
              </option>
              {(!p.reason || p.reason === "maintenance") && (
                <option value="maintenance">Pemeliharaan</option>
              )}
              {(!p.reason || p.reason === "privacy") && (
                <option value="privacy">Privasi</option>
              )}
            </select>
          </label>
          <label className="block">
            Ketik <strong>{phrase}</strong>
            <input
              className={field}
              required
              autoComplete="off"
              name="phrase"
              pattern={phrase}
            />
          </label>
          <label className="block">
            Kode autentikator baru
            <input
              className={field}
              name="code"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
            />
          </label>
          <div className="flex justify-end gap-4">
            <button
              type="button"
              disabled={busy}
              onClick={() => ref.current?.close()}
            >
              Batal
            </button>
            <button disabled={busy} className={button}>
              {busy ? "Memproses…" : title}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
