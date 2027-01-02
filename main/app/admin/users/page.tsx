import { io } from "next/cache";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAdminContext } from "@/lib/auth/admin";
import { listAdminUsers } from "@/lib/db/services/admin";

function formatNumber(val: number): string {
  return val.toLocaleString("id-ID");
}

function formatDateWib(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

type Props = {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
};
async function UsersTableContent({ searchParams }: Props) {
  await io();
  const ctx = await getAdminContext();
  if (!ctx.ok) {
    if (ctx.reason === "mfa" || ctx.reason === "expired")
      redirect("/auth/admin-mfa");
    if (ctx.reason === "unauthenticated") {
      redirect("/auth/login?next=/admin/users");
    }
    notFound();
  }

  const params = await searchParams;
  const q = String(params.q ?? "")
    .trim()
    .slice(0, 120);
  const status = String(params.status ?? "");
  const { users: all, day, monthStart } = await listAdminUsers();
  const filtered = all.filter((u) => {
    if (
      !u.email.toLowerCase().includes(q.toLowerCase()) &&
      !u.id.includes(q.toLowerCase())
    )
      return false;
    switch (status) {
      case "active":
        return u.limits?.is_active && !u.banned && !u.cleanupPending;
      case "inactive":
        return u.limits?.is_active === false;
      case "cleanup":
        return u.cleanupPending;
      case "banned":
        return u.banned;
      case "unlimited":
        return u.limits?.unlimited;
      case "missing":
        return !u.limits;
      default:
        return true;
    }
  });
  const pages = Math.max(1, Math.ceil(filtered.length / 20));
  const page = Math.min(
    pages,
    Math.max(1, Math.floor(Number(params.page) || 1)),
  );
  const users = filtered.slice((page - 1) * 20, page * 20);
  const url = (n: number) =>
    "/admin/users?" + new URLSearchParams({ q, status, page: String(n) });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e2e8f0] pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#18181b]">
            Pengelolaan Akun dan Kuota
          </h1>
          <p className="mt-1 text-sm text-[#52525b]">
            Menampilkan agregat pemakaian hari ini ({day} WIB) dan periode bulan
            sejak {monthStart}. Data bisnis workspace tidak diakses di halaman
            ini.
          </p>
        </div>
        <p className="text-sm font-medium text-[#18181b]">
          {formatNumber(filtered.length)} dari {formatNumber(all.length)} akun
        </p>
      </div>

      <form
        className="flex flex-wrap gap-3 text-sm"
        action="/admin/users"
        key={JSON.stringify([q, status])}
      >
        <input
          type="search"
          name="q"
          aria-label="Cari email atau ID"
          placeholder="Cari email atau ID pengguna"
          defaultValue={q}
          maxLength={120}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5"
        />
        <select
          aria-label="Filter pengguna"
          name="status"
          defaultValue={status}
          className="rounded-lg border border-slate-300 px-3 py-2.5"
        >
          <option value="">Semua akun</option>
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
          <option value="cleanup">Penghapusan tertunda</option>
          <option value="banned">Login diblokir</option>
          <option value="unlimited">Tanpa batas</option>
          <option value="missing">Belum diatur</option>
        </select>
        <button className="rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white">
          Cari
        </button>
        <Link href="/admin/users" className="px-2 py-2.5 text-blue-700">
          Hapus filter
        </Link>
      </form>
      {users.length === 0 ? (
        <section className="rounded-md border border-[#e2e8f0] bg-white p-8 text-center">
          <h2 className="text-base font-semibold text-[#18181b]">
            Tidak ada akun yang cocok
          </h2>
          <p className="mt-2 text-sm text-[#52525b]">
            Coba ubah kata pencarian atau filter.
          </p>
        </section>
      ) : (
        <div className="overflow-x-auto rounded-md border border-[#e2e8f0] bg-white">
          <table className="w-full min-w-[900px] border-collapse text-left text-sm">
            <thead className="border-b border-[#e2e8f0] bg-[#f8fafc] text-xs font-semibold text-[#52525b]">
              <tr>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Bergabung</th>
                <th className="px-4 py-3">Limit token</th>
                <th className="px-4 py-3">Limit run</th>
                <th className="px-4 py-3">Maks output</th>
                <th className="px-4 py-3">Pemakaian hari ini</th>
                <th className="px-4 py-3">Pemakaian bulan ini</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0]">
              {users.map((user) => {
                const limit = user.limits;
                return (
                  <tr
                    key={user.id}
                    className="align-top transition-colors hover:bg-[#f8fafc]"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="font-medium text-[#18181b] underline-offset-2 hover:text-[#2563eb] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563eb]"
                      >
                        {user.email}
                      </Link>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <span className="inline-block rounded border border-[#cbd5e1] bg-[#f8fafc] px-1.5 py-0.5 text-xs font-medium text-[#3f3f46]">
                          {user.role}
                        </span>
                        {user.cleanupPending && (
                          <Link
                            href={`/admin/users/${user.id}`}
                            className="rounded bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900"
                          >
                            Lanjutkan penghapusan
                          </Link>
                        )}
                        {user.banned && (
                          <span className="text-xs font-medium text-red-700">
                            Login diblokir
                          </span>
                        )}
                        {limit && !limit.is_active && (
                          <span className="inline-block rounded border border-[#fecaca] bg-[#fef2f2] px-1.5 py-0.5 text-xs font-medium text-[#991b1b]">
                            Nonaktif
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[#52525b]">
                      {formatDateWib(user.createdAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums text-[#18181b]">
                      {limit?.unlimited
                        ? "Tanpa batas"
                        : limit
                          ? `${formatNumber(limit.daily_tokens)} / ${formatNumber(limit.monthly_tokens)}`
                          : "Belum diprovisi"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums text-[#18181b]">
                      {limit?.unlimited
                        ? "Tanpa batas"
                        : limit
                          ? formatNumber(limit.daily_runs)
                          : "-"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums text-[#18181b]">
                      {limit ? formatNumber(limit.max_output_tokens) : "-"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums text-[#18181b]">
                      {limit ? (
                        <div className="space-y-0.5">
                          <div>
                            {formatNumber(user.today.totalTokens)} /{" "}
                            {limit.unlimited
                              ? "tanpa batas"
                              : limit.daily_tokens === 0
                                ? "diblokir"
                                : `${formatNumber(limit.daily_tokens)} token`}
                          </div>
                          <div className="text-xs text-[#52525b]">
                            {formatNumber(user.today.runs)} /{" "}
                            {limit.unlimited
                              ? "tanpa batas"
                              : limit.daily_runs === 0
                                ? "diblokir"
                                : `${formatNumber(limit.daily_runs)} run`}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[#52525b]">Belum diprovisi</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums text-[#18181b]">
                      {limit ? (
                        <div>
                          {formatNumber(user.month.totalTokens)} /{" "}
                          {limit.unlimited
                            ? "tanpa batas"
                            : limit.monthly_tokens === 0
                              ? "diblokir"
                              : formatNumber(limit.monthly_tokens)}
                        </div>
                      ) : (
                        <span className="text-[#52525b]">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {!limit ? (
                        <span className="inline-block rounded border border-[#fde68a] bg-[#fffbeb] px-2 py-0.5 text-xs font-medium text-[#92400e]">
                          Belum diprovisi
                        </span>
                      ) : limit.is_active ? (
                        <span className="inline-block rounded border border-[#99f6e4] bg-[#f0fdfa] px-2 py-0.5 text-xs font-medium text-[#1d4ed8]">
                          Aktif
                        </span>
                      ) : (
                        <span className="inline-block rounded border border-[#fecaca] bg-[#fef2f2] px-2 py-0.5 text-xs font-medium text-[#991b1b]">
                          Nonaktif
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="inline-flex min-h-[44px] items-center rounded border border-[#cbd5e1] bg-white px-3 text-sm font-medium text-[#18181b] hover:border-[#2563eb] hover:text-[#2563eb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563eb]"
                      >
                        Detail
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <nav
        aria-label="Halaman pengguna"
        className="flex items-center justify-end gap-4 text-sm"
      >
        {page > 1 && (
          <Link className="text-blue-700" href={url(page - 1)}>
            Sebelumnya
          </Link>
        )}
        <span>
          Halaman {page} dari {pages}
        </span>
        {page < pages && (
          <Link className="text-blue-700" href={url(page + 1)}>
            Berikutnya
          </Link>
        )}
      </nav>
    </div>
  );
}

export default function AdminUsersPage(props: Props) {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-[#52525b]">
          Memuat daftar akun dan kuota...
        </p>
      }
    >
      <UsersTableContent {...props} />
    </Suspense>
  );
}
