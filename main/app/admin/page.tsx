import { Users, Coins, UserCheck, ArrowUpRight } from "lucide-react";
import { UsageChart } from "./UsageChart";
import Loading from "./loading";
import { io } from "next/cache";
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
  await io();
  const ctx = await getAdminContext();
  if (!ctx.ok) {
    if (ctx.reason === "mfa" || ctx.reason === "expired")
      redirect("/auth/admin-mfa");
    if (ctx.reason === "unauthenticated") {
      redirect("/auth/login?next=/admin");
    }
    notFound();
  }

  const overview = await getAdminOverview();

  const stats = [
    {
      label: "Total pengguna",
      icon: Users,
      value: overview.totalUsers,
      detail: `${overview.activeUsers} akun aktif · ${overview.inactiveUsers} nonaktif · ${overview.unprovisionedUsers} belum diatur`,
    },
    {
      label: "Token AI bulan ini",
      icon: Coins,
      value: overview.month.totalTokens,
      detail: `${formatNumber(overview.today.totalTokens)} token hari ini`,
    },
    {
      label: "Pengguna aktif bulan ini",
      icon: UserCheck,
      value: overview.month.activeUsers,
      detail: "Pengguna unik yang memakai AI",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Ringkasan</h1>
          <p className="mt-1 text-sm text-slate-500">
            {new Date(overview.day).toLocaleDateString("id-ID", {
              dateStyle: "full",
              timeZone: "Asia/Jakarta",
            })}{" "}
            · WIB
          </p>
        </div>
        <Link
          href="/admin/users"
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Kelola pengguna <ArrowUpRight size={16} />
        </Link>
      </div>
      <section
        aria-label="Statistik ringkasan"
        className="grid gap-4 md:grid-cols-3"
      >
        {stats.map(({ label, icon: Icon, value, detail }) => (
          <div key={label} className="rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium text-slate-600">{label}</h2>
              <Icon
                size={34}
                className="shrink-0 rounded-lg bg-blue-50 p-2 text-blue-600"
              />
            </div>
            <p className="my-2 break-all text-3xl font-bold tracking-tight tabular-nums">
              {formatNumber(value)}
            </p>
            <p className="text-xs leading-5 text-slate-500">{detail}</p>
          </div>
        ))}
      </section>
      <UsageChart days={overview.daily} />
      <section className="overflow-hidden rounded-2xl border border-slate-200">
        <h2 className="px-5 pt-5 font-semibold">Aktivitas pengguna terbaru</h2>
        <p className="px-5 pb-4 pt-1 text-xs text-slate-500">
          Total pemakaian AI per pengguna pada tanggal yang tercantum.
        </p>
        {overview.recentUsage.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">Belum ada aktivitas AI.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm tabular-nums">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr>
                  {["Pengguna", "Permintaan", "Token", "Diperbarui (WIB)"].map(
                    (title, i) => (
                      <th
                        key={title}
                        scope="col"
                        className={i ? "px-5 py-3 text-right" : "px-5 py-3"}
                      >
                        {title}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.recentUsage.map((row) => (
                  <tr
                    key={row.id + row.updatedAt}
                    className="text-right hover:bg-blue-50/50"
                  >
                    <td className="px-5 py-4 text-left">
                      <Link
                        className="font-medium text-blue-700 hover:underline"
                        href={`/admin/users/${row.id}`}
                      >
                        {row.email}
                      </Link>
                    </td>
                    <td className="px-5">{formatNumber(row.runs)}</td>
                    <td className="px-5">{formatNumber(row.tokens)}</td>
                    <td className="whitespace-nowrap px-5 text-slate-500">
                      {formatDateTimeWib(row.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <details className="space-y-4 rounded-2xl border border-slate-200 p-5">
        <summary className="cursor-pointer font-semibold">
          Rincian kuota dan akun
        </summary>
        <p className="text-sm text-slate-600">
          Hari ini · {formatNumber(overview.today.tokensIn)} token masuk ·{" "}
          {formatNumber(overview.today.tokensOut)} token keluar ·{" "}
          {formatNumber(overview.today.runs)} permintaan. Bulan ini ·{" "}
          {formatNumber(overview.month.runs)} permintaan.
        </p>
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
            <div className="rounded-md border border-[#e2e8f0] bg-white p-6 text-sm text-[#52525b]">
              Tidak ada akun aktif yang mendekati limit hari ini.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border border-[#e2e8f0] bg-white">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead className="border-b border-[#e2e8f0] bg-[#f8fafc] text-xs font-semibold text-[#52525b]">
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
                <tbody className="divide-y divide-[#e2e8f0]">
                  {overview.nearLimitUsers.map((user) => (
                    <tr key={user.id} className="hover:bg-[#f8fafc]">
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/users/${user.id}`}
                          className="font-medium text-[#18181b] underline-offset-2 hover:text-[#2563eb] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563eb]"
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
                        {formatNumber(user.dailyRunsLimit)} (
                        {user.dailyRunPercent}%)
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
            <div className="rounded-md border border-[#e2e8f0] bg-white p-6 text-sm text-[#52525b]">
              Tidak ada akun nonaktif saat ini.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border border-[#e2e8f0] bg-white">
              <table className="w-full min-w-[480px] border-collapse text-left text-sm">
                <thead className="border-b border-[#e2e8f0] bg-[#f8fafc] text-xs font-semibold text-[#52525b]">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      Email
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Diperbarui (WIB)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0]">
                  {overview.recentInactiveUsers.map((user) => (
                    <tr key={user.id} className="hover:bg-[#f8fafc]">
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/users/${user.id}`}
                          className="font-medium text-[#18181b] underline-offset-2 hover:text-[#2563eb] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563eb]"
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
      </details>
    </div>
  );
}

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<Loading />}>
      <AdminOverviewContent />
    </Suspense>
  );
}
