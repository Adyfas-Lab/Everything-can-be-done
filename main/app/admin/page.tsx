import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAdminContext } from "@/lib/auth/admin";
import { getAdminOverview } from "@/lib/db/services/admin";

function formatNumber(val: number): string {
  return val.toLocaleString("id-ID");
}

function formatDateTimeWib(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

async function AdminOverviewContent() {
  const ctx = await getAdminContext();
  if (!ctx.ok) {
    if (ctx.reason === "unauthenticated") {
      redirect("/auth/login?next=/admin");
    }
    notFound();
  }

  const overview = await getAdminOverview();

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e4e2dc] pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#18181b]">
            Ringkasan Sistem dan Kuota
          </h1>
          <p className="mt-1 text-sm text-[#52525b]">
            Agregat pemakaian hari ini ({overview.day} WIB) dan bulan berjalan
            sejak {overview.monthStart}. Tidak menampilkan data bisnis
            workspace pengguna.
          </p>
        </div>
        <Link
          href="/admin/users"
          className="inline-flex min-h-[44px] items-center rounded-md bg-[#0f766e] px-4 text-sm font-medium text-white transition-colors hover:bg-[#115e59] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]"
        >
          Kelola Akun
        </Link>
      </div>

      <section
        aria-label="Statistik ringkasan"
        className="grid grid-cols-1 gap-4 md:grid-cols-3"
      >
        <div className="rounded-md border border-[#e4e2dc] bg-white p-5">
          <h2 className="text-xs font-semibold text-[#52525b]">Total Akun</h2>
          <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-[#18181b]">
            {formatNumber(overview.totalUsers)}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[#52525b]">
            Aktif: {formatNumber(overview.activeUsers)} · Nonaktif:{" "}
            {formatNumber(overview.inactiveUsers)} · Belum diprovisi:{" "}
            {formatNumber(overview.unprovisionedUsers)}
          </p>
        </div>

        <div className="rounded-md border border-[#e4e2dc] bg-white p-5">
          <h2 className="text-xs font-semibold text-[#52525b]">
            Pemakaian Hari Ini (WIB)
          </h2>
          <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-[#18181b]">
            {formatNumber(overview.today.totalTokens)}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[#52525b] tabular-nums">
            Masuk: {formatNumber(overview.today.tokensIn)} · Keluar:{" "}
            {formatNumber(overview.today.tokensOut)} · Run:{" "}
            {formatNumber(overview.today.runs)}
          </p>
        </div>

        <div className="rounded-md border border-[#e4e2dc] bg-white p-5">
          <h2 className="text-xs font-semibold text-[#52525b]">
            Pemakaian Bulan Ini (WIB)
          </h2>
          <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums text-[#18181b]">
            {formatNumber(overview.month.totalTokens)}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[#52525b] tabular-nums">
            Run: {formatNumber(overview.month.runs)} · Akun aktif memakai:{" "}
            {formatNumber(overview.month.activeUsers)}
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[#18181b]">
            Akun Mendekati Limit
          </h2>
          <span className="text-xs text-[#52525b]">
            Sisa token harian 10% ke bawah atau run 80% ke atas
          </span>
        </div>

        {overview.nearLimitUsers.length === 0 ? (
          <div className="rounded-md border border-[#e4e2dc] bg-white p-6 text-sm text-[#52525b]">
            Tidak ada akun aktif yang mendekati limit hari ini.
          </div>
        ) : (
          <div
            role="region"
            tabIndex={0}
            aria-label="Tabel akun mendekati limit"
            className="overflow-x-auto rounded-md border border-[#e4e2dc] bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]"
          >
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <caption className="sr-only">
                Akun aktif yang mendekati limit token atau run hari ini
              </caption>
              <thead className="border-b border-[#e4e2dc] bg-[#f7f6f2] text-xs font-semibold text-[#52525b]">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Email
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Token Harian
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Sisa Token
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Run Harian
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4e2dc]">
                {overview.nearLimitUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-[#faf9f6]">
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="font-medium text-[#18181b] underline-offset-2 hover:text-[#0f766e] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]"
                      >
                        {user.email}
                      </Link>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-[#18181b]">
                      {user.dailyTokenPercent}%
                    </td>
                    <td className="px-4 py-3 tabular-nums text-[#52525b]">
                      {formatNumber(user.tokensRemaining)} /{" "}
                      {formatNumber(user.dailyTokensLimit)}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-[#18181b]">
                      {formatNumber(user.runsToday)} /{" "}
                      {formatNumber(user.dailyRunsLimit)} ({user.dailyRunPercent}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[#18181b]">
          Akun Nonaktif Terbaru
        </h2>

        {overview.recentInactiveUsers.length === 0 ? (
          <div className="rounded-md border border-[#e4e2dc] bg-white p-6 text-sm text-[#52525b]">
            Tidak ada akun nonaktif saat ini.
          </div>
        ) : (
          <div
            role="region"
            tabIndex={0}
            aria-label="Tabel akun nonaktif terbaru"
            className="overflow-x-auto rounded-md border border-[#e4e2dc] bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]"
          >
            <table className="w-full min-w-[480px] border-collapse text-left text-sm">
              <caption className="sr-only">
                Daftar akun nonaktif terbaru
              </caption>
              <thead className="border-b border-[#e4e2dc] bg-[#f7f6f2] text-xs font-semibold text-[#52525b]">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Email
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Diperbarui (WIB)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4e2dc]">
                {overview.recentInactiveUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-[#faf9f6]">
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="font-medium text-[#18181b] underline-offset-2 hover:text-[#0f766e] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]"
                      >
                        {user.email}
                      </Link>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums text-[#52525b]">
                      {formatDateTimeWib(user.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default function AdminOverviewPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-8 w-64 rounded bg-[#e4e2dc]" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="h-28 rounded-md border border-[#e4e2dc] bg-white" />
            <div className="h-28 rounded-md border border-[#e4e2dc] bg-white" />
            <div className="h-28 rounded-md border border-[#e4e2dc] bg-white" />
          </div>
        </div>
      }
    >
      <AdminOverviewContent />
    </Suspense>
  );
}
