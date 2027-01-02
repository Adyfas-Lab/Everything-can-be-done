import { Suspense } from "react";
import Link from "next/link";
import { ScrollText } from "lucide-react";
import { adminHistory } from "@/lib/db/services/admin-history";
import { requireOwnerPage } from "../require-owner";
import Loading from "../loading";

const categories = [
  ["", "Semua"],
  ["users", "Pengguna"],
  ["data", "Pembersihan"],
  ["security", "Keamanan"],
  ["system", "Sistem"],
];
const events = new Map(
  Object.entries({
    limits: "Perubahan kuota dan akses",
    mfa: "Verifikasi masuk",
    confirm: "Konfirmasi MFA",
    stt: "Pengaturan suara",
    data: "Pembersihan data",
    account: "Penghapusan akun",
    reset: "Pembersihan massal",
    cleanup: "Pembersihan pengguna",
    control: "Kontrol akun",
  }),
);
const reasons = new Map(
  Object.entries({
    maintenance: "Pemeliharaan",
    privacy: "Privasi",
    request: "Permintaan pengguna",
    abuse: "Penyalahgunaan",
  }),
);
const fields = new Map(
  Object.entries({
    daily_tokens: "Token harian",
    monthly_tokens: "Token bulanan",
    daily_runs: "Analisis harian",
    max_output_tokens: "Batas keluaran",
    unlimited: "Tanpa batas",
    is_active: "Akun aktif",
  }),
);
function value(v: unknown) {
  return typeof v === "boolean"
    ? v
      ? "Ya"
      : "Tidak"
    : typeof v === "number"
      ? v.toLocaleString("id-ID")
      : "—";
}
type Props = { searchParams: Promise<{ jenis?: string; halaman?: string }> };
async function Content({ searchParams }: Props) {
  await requireOwnerPage("/admin/audit");
  const params = await searchParams;
  const kind = categories.find(([key]) => key === params.jenis)?.[0] ?? "";
  const page = Math.min(
    100000,
    Math.max(1, Math.floor(Number(params.halaman)) || 1),
  );
  const rows = await adminHistory(kind, page);
  const href = (n: number) => "/admin/audit?jenis=" + kind + "&halaman=" + n;
  return (
    <div className="space-y-6">
      <h1 className="flex items-center gap-2 text-2xl font-semibold">
        <ScrollText className="text-blue-600" />
        Log audit
      </h1>
      <nav
        className="flex flex-wrap gap-2 text-sm"
        aria-label="Jenis aktivitas"
      >
        {categories.map(([key, label]) => (
          <Link
            key={key}
            href={"/admin/audit?jenis=" + key}
            aria-current={key === kind ? "page" : undefined}
            className={
              "rounded-lg px-4 py-2 " +
              (kind === key
                ? "bg-blue-600 text-white"
                : "bg-slate-100 text-slate-700")
            }
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="overflow-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              {[
                "Waktu (WIB)",
                "Pelaku",
                "Tindakan dan alasan",
                "Target",
                "Hasil",
              ].map((h) => (
                <th key={h} className="p-4 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 20).map((r) => {
              const d = r.details;
              const status =
                r.result === "ok"
                  ? "Berhasil"
                  : r.result === "failed"
                    ? "Gagal"
                    : r.result === "retry"
                      ? "Perlu dilanjutkan"
                      : "Diproses";
              return (
                <tr key={r.id} className="border-t border-slate-100 align-top">
                  <td className="p-4">
                    {new Date(r.at).toLocaleString("id-ID", {
                      timeZone: "Asia/Jakarta",
                      dateStyle: "medium",
                      timeStyle: "medium",
                    })}
                  </td>
                  <td className="break-all p-4">{r.admin_email ?? "Sistem"}</td>
                  <td className="min-w-56 p-4">
                    <strong className="font-medium">
                      {events.get(r.event) ?? r.event}
                    </strong>
                    {r.reason && (
                      <p className="mt-1 break-words text-slate-500">
                        {r.category === "data"
                          ? reasons.get(r.reason)
                          : r.reason}
                      </p>
                    )}
                    {d?.before &&
                      Array.from(fields).map(
                        ([key, label]) =>
                          d.before[key] !== d.after[key] && (
                            <p
                              key={key}
                              className="mt-1 text-xs text-slate-600"
                            >
                              {label} {value(d.before[key])} →{" "}
                              {value(d.after[key])}
                            </p>
                          ),
                      )}
                    {r.category === "data" && (
                      <p className="mt-1 text-xs text-slate-600">
                        {d.threads ?? 0} percakapan · {d.objects ?? 0} file
                      </p>
                    )}
                  </td>
                  <td className="break-all p-4">
                    {r.target ? (
                      <Link
                        className="text-blue-700"
                        href={"/admin/users/" + r.target}
                      >
                        {r.user_email ?? r.target}
                      </Link>
                    ) : r.event === "reset" ? (
                      "Semua pengguna"
                    ) : r.category === "data" ? (
                      "Anonim"
                    ) : r.event === "stt" ? (
                      "Layanan suara"
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="p-4">
                    <span
                      className={
                        "inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium " +
                        (r.result === "ok"
                          ? "bg-emerald-50 text-emerald-800"
                          : r.result === "failed"
                            ? "bg-red-50 text-red-800"
                            : "bg-amber-50 text-amber-800")
                      }
                    >
                      {status}
                    </span>
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={5} className="p-10 text-center text-slate-500">
                  Belum ada aktivitas pada halaman ini.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex gap-5 text-sm text-blue-700">
        {page > 1 && <Link href={href(page - 1)}>Sebelumnya</Link>}
        <span className="text-slate-600">Halaman {page}</span>
        {rows.length > 20 && <Link href={href(page + 1)}>Berikutnya</Link>}
      </div>
    </div>
  );
}
export default function Page(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Content {...props} />
    </Suspense>
  );
}
