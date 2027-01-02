import { cleanupPreview } from "@/lib/db/services/user-cleanup";
import { CleanupPanel } from "./CleanupPanel";
import { AccountControls } from "./AccountControls";
import { getSqlClient } from "@/lib/db/client";
import { getUsageSummary } from "@/lib/db/repositories/usage";
import { io } from "next/cache";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAdminContext } from "@/lib/auth/admin";
import {
  getAdminUserDetail,
  type AdminLimitValues,
} from "@/lib/db/services/admin";
import { LimitEditForm } from "./LimitEditForm";

function formatNumber(val: number): string {
  return val.toLocaleString("id-ID");
}

function formatDateTimeWib(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

function formatDiff(
  before: AdminLimitValues,
  after: AdminLimitValues,
): string[] {
  const fields: Array<{ key: keyof AdminLimitValues; label: string }> = [
    { key: "daily_tokens", label: "Token harian" },
    { key: "monthly_tokens", label: "Token bulanan" },
    { key: "daily_runs", label: "Run harian" },
    { key: "max_output_tokens", label: "Maks output" },
    { key: "is_active", label: "Status aktif" },
  ];

  if ("action" in after && typeof after.action === "string")
    return [after.action];
  const changes: string[] = [];
  if (!!before.unlimited !== !!after.unlimited)
    changes.push(
      after.unlimited
        ? "Kuota tanpa batas diaktifkan"
        : "Kuota terbatas diaktifkan",
    );
  for (const field of fields) {
    const prev = before[field.key];
    const next = after[field.key];
    if (prev !== next) {
      const prevStr =
        typeof prev === "boolean"
          ? prev
            ? "aktif"
            : "nonaktif"
          : formatNumber(prev ?? 0);
      const nextStr =
        typeof next === "boolean"
          ? next
            ? "aktif"
            : "nonaktif"
          : formatNumber(next ?? 0);
      changes.push(`${field.label}: ${prevStr} -> ${nextStr}`);
    }
  }
  return changes;
}

async function UserDetailContent({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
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

  const { userId } = await params;
  const detail = await getAdminUserDetail(userId);
  if (!detail) {
    notFound();
  }

  const q = getSqlClient();
  const [auth] =
    await q`select coalesce(banned_until>now(),false) as banned from auth.users where id=${detail.profile.id}`;
  const preview =
    detail.profile.role === "user" &&
    detail.profile.id !== ctx.admin.id &&
    detail.limits &&
    auth
      ? await cleanupPreview(detail.profile.id).catch(() => null)
      : null;
  const quota = await getUsageSummary(detail.profile.id);
  return (
    <div className="space-y-8">
      <div className="space-y-2 border-b border-[#e2e8f0] pb-5">
        <Link
          href="/admin/users"
          className="inline-flex min-h-[44px] items-center text-sm font-medium text-[#2563eb] hover:text-[#1d4ed8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563eb]"
        >
          Kembali ke daftar akun
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#18181b]">
              {detail.profile.email}
            </h1>
            <p className="mt-1 text-sm text-[#52525b]">
              Peran: {detail.profile.role} (read-only) | Terdaftar{" "}
              {formatDateTimeWib(detail.profile.createdAt)} WIB
            </p>
          </div>
          {detail.limits ? (
            <span
              className={`inline-block rounded border px-2.5 py-1 text-xs font-medium ${
                detail.limits.is_active
                  ? "border-[#99f6e4] bg-[#f0fdfa] text-[#1d4ed8]"
                  : "border-[#fecaca] bg-[#fef2f2] text-[#991b1b]"
              }`}
            >
              {detail.limits.is_active ? "Aktif" : "Nonaktif"}
            </span>
          ) : (
            <span className="inline-block rounded border border-[#fde68a] bg-[#fffbeb] px-2.5 py-1 text-xs font-medium text-[#92400e]">
              Belum diprovisi
            </span>
          )}
        </div>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-md border border-[#e2e8f0] bg-white p-5">
          <h2 className="text-xs font-semibold text-[#52525b]">
            Pemakaian hari ini ({detail.referenceDay} WIB)
          </h2>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[#18181b]">
            {formatNumber(detail.today.totalTokens)} token
          </p>
          <p className="mt-1 text-xs tabular-nums text-[#52525b]">
            Masuk: {formatNumber(detail.today.tokensIn)} | Keluar:{" "}
            {formatNumber(detail.today.tokensOut)} | Run:{" "}
            {formatNumber(detail.today.runs)}
          </p>
        </div>

        <div className="rounded-md border border-[#e2e8f0] bg-white p-5">
          <h2 className="text-xs font-semibold text-[#52525b]">
            Pemakaian bulan ini (WIB)
          </h2>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-[#18181b]">
            {formatNumber(detail.month.totalTokens)} token
          </p>
          <p className="mt-1 text-xs tabular-nums text-[#52525b]">
            Masuk: {formatNumber(detail.month.tokensIn)} | Keluar:{" "}
            {formatNumber(detail.month.tokensOut)} | Run:{" "}
            {formatNumber(detail.month.runs)}
          </p>
        </div>

        <div className="rounded-md border border-[#e2e8f0] bg-white p-5">
          <h2 className="text-xs font-semibold text-[#52525b]">
            Pembaruan limit terakhir
          </h2>
          <p className="mt-2 text-sm font-medium text-[#18181b]">
            {detail.limits
              ? `${formatDateTimeWib(detail.limits.updatedAt)} WIB`
              : "Belum tersedia"}
          </p>
          <p className="mt-1 text-xs text-[#52525b]">
            Oleh: {detail.limits?.updatedByEmail ?? "sistem/seed"}
          </p>
        </div>
      </section>

      <p className="rounded-lg bg-blue-50 p-4 text-sm text-blue-900">
        {detail.limits?.unlimited
          ? "Mode tanpa batas"
          : "Pemakaian sejak reset terakhir"}{" "}
        · Hari ini {formatNumber(quota.daily.total_tokens)} token dan{" "}
        {formatNumber(quota.daily.runs)} permintaan · Bulan ini{" "}
        {formatNumber(quota.monthly.total_tokens)} token
      </p>
      {!preview && detail.profile.role === "user" && detail.limits && auth && (
        <p
          role="alert"
          className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900"
        >
          Pratinjau penghapusan tidak tersedia. Muat ulang untuk memeriksa
          kembali.
        </p>
      )}
      {preview && <CleanupPanel id={detail.profile.id} preview={preview} />}
      {!preview?.pending &&
        detail.limits &&
        auth &&
        detail.profile.id !== ctx.admin.id && (
          <AccountControls
            id={detail.profile.id}
            email={detail.profile.email}
            banned={auth.banned}
          />
        )}
      {preview?.pending ? null : detail.limits ? (
        <LimitEditForm
          userId={detail.profile.id}
          initialLimits={detail.limits}
          isSelf={detail.profile.id === ctx.admin.id}
        />
      ) : (
        <section className="rounded-md border border-[#fde68a] bg-[#fffbeb] p-5 text-sm text-[#92400e]">
          Baris limit belum tersedia untuk akun ini. Jalankan provisioning akun
          sebelum mengubah limit.
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-[#18181b]">
          Pemakaian 30 hari terakhir (WIB)
        </h2>
        {detail.last30Days.length === 0 ? (
          <p className="rounded-md border border-[#e2e8f0] bg-white p-5 text-sm text-[#52525b]">
            Belum ada pemakaian tercatat dalam 30 hari terakhir.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-[#e2e8f0] bg-white">
            <table className="w-full min-w-[540px] border-collapse text-left text-sm">
              <thead className="border-b border-[#e2e8f0] bg-[#f8fafc] text-xs font-semibold text-[#52525b]">
                <tr>
                  <th className="px-4 py-2.5">Tanggal</th>
                  <th className="px-4 py-2.5 text-right">Token masuk</th>
                  <th className="px-4 py-2.5 text-right">Token keluar</th>
                  <th className="px-4 py-2.5 text-right">Total token</th>
                  <th className="px-4 py-2.5 text-right">Run</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0] tabular-nums">
                {detail.last30Days.map((row) => (
                  <tr key={row.day}>
                    <td className="px-4 py-2.5 text-[#18181b]">{row.day}</td>
                    <td className="px-4 py-2.5 text-right text-[#52525b]">
                      {formatNumber(row.tokensIn)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-[#52525b]">
                      {formatNumber(row.tokensOut)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium text-[#18181b]">
                      {formatNumber(row.totalTokens)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-[#18181b]">
                      {formatNumber(row.runs)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-[#18181b]">
          Riwayat perubahan limit (immutable)
        </h2>
        {detail.auditLogs.length === 0 ? (
          <p className="rounded-md border border-[#e2e8f0] bg-white p-5 text-sm text-[#52525b]">
            Belum ada riwayat perubahan limit untuk akun ini.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-[#e2e8f0] bg-white">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead className="border-b border-[#e2e8f0] bg-[#f8fafc] text-xs font-semibold text-[#52525b]">
                <tr>
                  <th className="px-4 py-2.5">Waktu (WIB)</th>
                  <th className="px-4 py-2.5">Admin</th>
                  <th className="px-4 py-2.5">Perubahan</th>
                  <th className="px-4 py-2.5">Alasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e8f0]">
                {detail.auditLogs.map((log) => {
                  const diffs = formatDiff(log.beforeValue, log.afterValue);
                  return (
                    <tr key={log.id} className="align-top">
                      <td className="px-4 py-3 whitespace-nowrap text-[#52525b]">
                        {formatDateTimeWib(log.createdAt)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[#18181b]">
                        {log.changedByEmail}
                      </td>
                      <td className="px-4 py-3 text-[#18181b]">
                        {diffs.length > 0 ? (
                          <ul className="space-y-0.5">
                            {diffs.map((item) => (
                              <li key={item} className="tabular-nums">
                                {item}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-[#52525b]">Tidak ada diff</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#52525b]">
                        {log.reason || "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  return (
    <Suspense
      fallback={<p className="text-sm text-[#52525b]">Memuat detail akun...</p>}
    >
      <UserDetailContent params={params} />
    </Suspense>
  );
}
