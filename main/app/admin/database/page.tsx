import { Suspense } from "react";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { Database, ShieldCheck } from "lucide-react";
import { getAdminContext } from "@/lib/auth/admin";
import { resetPreview } from "@/lib/db/services/user-cleanup";
import Loading from "../loading";
import { ResetPanel } from "./ResetPanel";

async function Content() {
  await io();
  const ctx = await getAdminContext();
  if (!ctx.ok) {
    if (ctx.reason === "mfa" || ctx.reason === "expired")
      redirect("/auth/admin-mfa");
    if (ctx.reason === "unauthenticated")
      redirect("/auth/login?next=/admin/database");
    notFound();
  }
  const preview = await resetPreview();
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Database className="text-blue-600" />
          Basis data
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Kelola data kerja semua pengguna biasa. Workspace pemilik tidak
          termasuk.
        </p>
      </header>
      <section className="flex gap-3 rounded-xl bg-blue-50 p-5 text-sm text-blue-950">
        <ShieldCheck className="shrink-0 text-blue-600" />
        <div>
          <h2 className="font-semibold">Data yang tetap tersimpan</h2>
          <p className="mt-1">
            Akun, workspace dasar, kuota, statistik penggunaan, pengaturan dan
            riwayat kuota. Audit kerja hanya menyimpan metadata anonim.
          </p>
        </div>
      </section>
      <ResetPanel preview={preview} />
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
