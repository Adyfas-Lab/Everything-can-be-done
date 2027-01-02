import { Suspense } from "react";
import { ShieldCheck, KeyRound, Clock, Smartphone } from "lucide-react";
import Link from "next/link";
import { ownerSecurity } from "@/lib/db/services/admin-history";
import { requireOwnerPage } from "../require-owner";
import Loading from "../loading";

async function Content() {
  const owner = await requireOwnerPage("/admin/security");
  const report = await ownerSecurity(owner.id);
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="flex items-center gap-2 text-2xl font-semibold">
        <ShieldCheck className="text-blue-600" />
        Keamanan
      </h1>
      <section className="rounded-xl border border-slate-200 p-5">
        <h2 className="font-semibold">Sesi pemilik</h2>
        <p className="mt-1 break-all text-sm text-slate-600">{owner.email}</p>
        <div className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
          {[
            [KeyRound, "Kata sandi terverifikasi"],
            [Smartphone, "MFA terverifikasi"],
            [Clock, "Masa sesi maksimal 8 jam"],
          ].map(([Icon, text]) => (
            <div key={String(text)} className="flex items-center gap-2">
              <Icon size={18} className="text-blue-600" />
              {String(text)}
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-xl bg-slate-50 p-5">
        <h2 className="font-semibold">Aktivitas autentikasi</h2>
        <p className="mt-1 text-sm text-slate-600">
          Batas percobaan berlaku selama lima menit, termasuk percobaan yang
          berhasil.
        </p>
        <dl className="mt-5 grid gap-4 sm:grid-cols-3">
          {[
            ["Login", report.logins + " / 10"],
            ["MFA dan konfirmasi", report.mfa + " / 5"],
            ["MFA gagal dalam 24 jam", report.rejected],
          ].map(([name, count]) => (
            <div
              key={name}
              className="rounded-lg border border-slate-200 bg-white p-4"
            >
              <dt className="text-sm text-slate-600">{name}</dt>
              <dd className="mt-2 text-2xl font-semibold">{count}</dd>
            </div>
          ))}
        </dl>
        <Link
          href="/admin/audit?jenis=security"
          className="mt-5 inline-block text-sm font-medium text-blue-700"
        >
          Lihat riwayat keamanan →
        </Link>
      </section>
    </div>
  );
}
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}
