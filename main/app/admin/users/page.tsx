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

async function UsersTableContent() {
  const ctx = await getAdminContext();
  if (!ctx.ok) {
    if (ctx.reason === "unauthenticated") {
      redirect("/auth/login?next=/admin/users");
    }
    notFound();
  }

  const { users, day, monthStart } = await listAdminUsers();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e4e2dc] pb-5">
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
          Total akun: {formatNumber(users.length)}
        </p>
      </div>

      {users.length === 0 ? (
        <section className="rounded-md border border-[#e4e2dc] bg-white p-8 text-center">
          <h2 className="text-base font-semibold text-[#18181b]">
            Belum ada akun terdaftar
          </h2>
          <p className="mt-2 text-sm text-[#52525b]">
            Jalankan proses seed akun untuk membuat akun admin dan akun demo
            awal.
          </p>
        </section>
      ) : (
        <div
          role="region"
          tabIndex={0}
          aria-label="Tabel daftar akun dan kuota"
          className="overflow-x-auto rounded-md border border-[#e4e2dc] bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]"
        >
          <table className="w-full min-w-[900px] border-collapse text-left text-sm">
            <caption className="sr-only">
              Daftar akun terdaftar beserta kuota dan pemakaian
            </caption>
            <thead className="border-b border-[#e4e2dc] bg-[#f7f6f2] text-xs font-semibold text-[#52525b]">
              <tr>
                <th scope="col" className="px-4 py-3">Email</th>
                <th scope="col" className="px-4 py-3">Bergabung</th>
                <th scope="col" className="px-4 py-3">Limit token</th>
                <th scope="col" className="px-4 py-3">Limit run</th>
                <th scope="col" className="px-4 py-3">Maks output</th>
                <th scope="col" className="px-4 py-3">Pemakaian hari ini</th>
                <th scope="col" className="px-4 py-3">Pemakaian bulan ini</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e4e2dc]">
              {users.map((user) => {
                const limit = user.limits;
                return (
                  <tr
                    key={user.id}
                    className="align-top transition-colors hover:bg-[#faf9f6]"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="font-medium text-[#18181b] underline-offset-2 hover:text-[#0f766e] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]"
                      >
                        {user.email}
                      </Link>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <span className="inline-block rounded border border-[#d4d1c9] bg-[#f7f6f2] px-1.5 py-0.5 text-xs font-medium text-[#3f3f46]">
                          {user.role}
                        </span>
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
                      {limit
                        ? `${formatNumber(limit.daily_tokens)} / ${formatNumber(limit.monthly_tokens)}`
                        : "Belum diprovisi"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums text-[#18181b]">
                      {limit ? formatNumber(limit.daily_runs) : "-"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums text-[#18181b]">
                      {limit ? formatNumber(limit.max_output_tokens) : "-"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums text-[#18181b]">
                      {limit ? (
                        <div className="space-y-0.5">
                          <div>
                            {formatNumber(user.today.totalTokens)} /{" "}
                            {limit.daily_tokens === 0
                              ? "diblokir"
                              : `${formatNumber(limit.daily_tokens)} token`}
                          </div>
                          <div className="text-xs text-[#52525b]">
                            {formatNumber(user.today.runs)} /{" "}
                            {limit.daily_runs === 0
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
                          {limit.monthly_tokens === 0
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
                        <span className="inline-block rounded border border-[#99f6e4] bg-[#f0fdfa] px-2 py-0.5 text-xs font-medium text-[#115e59]">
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
                        className="inline-flex min-h-[44px] items-center rounded border border-[#d4d1c9] bg-white px-3 text-sm font-medium text-[#18181b] hover:border-[#0f766e] hover:text-[#0f766e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]"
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
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-[#52525b]">Memuat daftar akun dan kuota...</p>
      }
    >
      <UsersTableContent />
    </Suspense>
  );
}
