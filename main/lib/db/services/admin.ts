import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, getSqlClient } from "@/lib/db/client";
import {
  limitAuditLog,
  profiles,
  usageDaily,
  userLimits,
} from "@/lib/db/schema";
import { toDateOnly, toIso } from "@/lib/db/mappers";
import { jakartaDay, jakartaMonthStart } from "@/lib/time";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AdminLimitValues = {
  unlimited?: boolean;
  daily_tokens: number;
  monthly_tokens: number;
  daily_runs: number;
  max_output_tokens: number;
  is_active: boolean;
};

export type AdminUserListItem = {
  cleanupPending: boolean;
  banned: boolean;
  id: string;
  email: string;
  role: "user" | "admin";
  createdAt: string;
  limits: (AdminLimitValues & { updatedAt: string }) | null;
  today: { tokensIn: number; tokensOut: number; totalTokens: number; runs: number };
  month: { tokensIn: number; tokensOut: number; totalTokens: number; runs: number };
};

export type AdminUserDetail = {
  profile: {
    id: string;
    email: string;
    role: "user" | "admin";
    createdAt: string;
    updatedAt: string;
  };
  limits: (AdminLimitValues & { updatedAt: string; updatedByEmail: string | null }) | null;
  today: { tokensIn: number; tokensOut: number; totalTokens: number; runs: number };
  month: { tokensIn: number; tokensOut: number; totalTokens: number; runs: number };
  last30Days: Array<{
    day: string;
    tokensIn: number;
    tokensOut: number;
    totalTokens: number;
    runs: number;
  }>;
  auditLogs: Array<{
    id: string;
    beforeValue: AdminLimitValues;
    afterValue: AdminLimitValues;
    reason: string | null;
    createdAt: string;
    changedByEmail: string;
  }>;
  referenceDay: string;
};

function subtractDaysIso(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - days);
  return dt.toISOString().slice(0, 10);
}

export type AdminOverview = {
  daily: Array<{ day: string; tokens: number; runs: number }>;
  recentUsage: Array<{ id: string; email: string; updatedAt: string; tokens: number; runs: number }>;
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  unprovisionedUsers: number;
  today: {
    tokensIn: number;
    tokensOut: number;
    totalTokens: number;
    runs: number;
  };
  month: {
    tokensIn: number;
    tokensOut: number;
    totalTokens: number;
    runs: number;
    activeUsers: number;
  };
  nearLimitUsers: Array<{
    id: string;
    email: string;
    dailyTokenPercent: number;
    dailyRunPercent: number;
    tokensRemaining: number;
    dailyTokensLimit: number;
    runsToday: number;
    dailyRunsLimit: number;
  }>;
  recentInactiveUsers: Array<{
    id: string;
    email: string;
    updatedAt: string;
  }>;
  day: string;
  monthStart: string;
};

export async function getAdminOverview(
  now = new Date(),
): Promise<AdminOverview> {
  const today = jakartaDay(now);
  const monthStart = jakartaMonthStart(today);
  const sqlClient = getSqlClient();

  const [counts] = await sqlClient`
    select
      count(*) as total_users,
      count(*) filter (where l.is_active is true) as active_users,
      count(*) filter (where l.is_active is false) as inactive_users,
      count(*) filter (where l.user_id is null) as unprovisioned_users
    from profiles p
    left join user_limits l on l.user_id = p.id
  `;

  const totals=sqlClient`(select user_id,day,tokens_in,tokens_out,runs from usage_daily
    union all select null::uuid,day,tokens_in,tokens_out,runs from deleted_usage)`;
  const [todayUsage] = await sqlClient`
    select
      coalesce(sum(tokens_in), 0) as tokens_in,
      coalesce(sum(tokens_out), 0) as tokens_out,
      coalesce(sum(runs), 0) as runs
    from ${totals} usage
    where day = ${today}::date
  `;

  const [monthUsage] = await sqlClient`
    select
      coalesce(sum(tokens_in), 0) as tokens_in,
      coalesce(sum(tokens_out), 0) as tokens_out,
      coalesce(sum(runs), 0) as runs,
      count(distinct user_id) as active_users
    from ${totals} usage
    where day >= ${monthStart}::date and day <= ${today}::date
  `;

  const nearRows = await sqlClient`
    select
      p.id,
      p.email,
      l.daily_tokens,
      l.daily_runs,
      coalesce(u.tokens_in, 0) + coalesce(u.tokens_out, 0) as used_tokens,
      coalesce(u.runs, 0) as used_runs
    from profiles p
    inner join user_limits l on l.user_id = p.id and l.is_active is true and not l.unlimited
    left join (
      select user_id, sum(tokens_in-exempt_in) as tokens_in, sum(tokens_out-exempt_out) as tokens_out, sum(runs-exempt_runs) as runs
      from usage_daily
      where day = ${today}::date
      group by user_id
    ) u on u.user_id = p.id
    where
      (l.daily_tokens > 0 and (l.daily_tokens - (coalesce(u.tokens_in, 0) + coalesce(u.tokens_out, 0))) <= l.daily_tokens * 0.1)
      or (l.daily_runs > 0 and coalesce(u.runs, 0) >= l.daily_runs * 0.8)
    order by greatest(
      case when l.daily_tokens > 0 then ((coalesce(u.tokens_in, 0) + coalesce(u.tokens_out, 0))::float / l.daily_tokens::float) else 0 end,
      case when l.daily_runs > 0 then (coalesce(u.runs, 0)::float / l.daily_runs::float) else 0 end
    ) desc, p.email asc
    limit 10
  `;

  const inactiveRows = await sqlClient`
    select p.id, p.email, l.updated_at
    from profiles p
    inner join user_limits l on l.user_id = p.id
    where l.is_active is false
    order by l.updated_at desc, p.email asc
    limit 10
  `;

  const [daily, recentUsage] = await Promise.all([
    sqlClient`
      select to_char(d.day, 'YYYY-MM-DD') as day,
        coalesce(sum(u.tokens_in + u.tokens_out), 0) as tokens,
        coalesce(sum(u.runs), 0) as runs
      from (select ${today}::date - i as day from generate_series(0,29) i) d
      left join ${totals} u on u.day = d.day
      group by d.day order by d.day
    `,
    sqlClient`
      select p.id, p.email, u.updated_at, u.tokens_in + u.tokens_out as tokens, u.runs
      from usage_daily u join profiles p on p.id = u.user_id
      where u.runs > 0 or u.tokens_in + u.tokens_out > 0
      order by u.updated_at desc limit 5
    `,
  ]);

  const todayIn = Number(todayUsage?.tokens_in ?? 0);
  const todayOut = Number(todayUsage?.tokens_out ?? 0);
  const monthIn = Number(monthUsage?.tokens_in ?? 0);
  const monthOut = Number(monthUsage?.tokens_out ?? 0);

  return {
    daily: daily.map(r => ({ day: String(r.day), tokens: Number(r.tokens), runs: Number(r.runs) })),
    recentUsage: recentUsage.map(r => ({
      id: String(r.id), email: String(r.email), updatedAt: toIso(r.updated_at as Date | string),
      tokens: Number(r.tokens), runs: Number(r.runs),
    })),
    totalUsers: Number(counts?.total_users ?? 0),
    activeUsers: Number(counts?.active_users ?? 0),
    inactiveUsers: Number(counts?.inactive_users ?? 0),
    unprovisionedUsers: Number(counts?.unprovisioned_users ?? 0),
    today: {
      tokensIn: todayIn,
      tokensOut: todayOut,
      totalTokens: todayIn + todayOut,
      runs: Number(todayUsage?.runs ?? 0),
    },
    month: {
      tokensIn: monthIn,
      tokensOut: monthOut,
      totalTokens: monthIn + monthOut,
      runs: Number(monthUsage?.runs ?? 0),
      activeUsers: Number(monthUsage?.active_users ?? 0),
    },
    nearLimitUsers: nearRows.map((r) => {
      const limitTokens = Number(r.daily_tokens ?? 0);
      const usedTokens = Number(r.used_tokens ?? 0);
      const limitRuns = Number(r.daily_runs ?? 0);
      const usedRuns = Number(r.used_runs ?? 0);
      return {
        id: String(r.id),
        email: String(r.email),
        dailyTokenPercent:
          limitTokens > 0 ? Math.min(100, Math.round((usedTokens / limitTokens) * 100)) : 0,
        dailyRunPercent:
          limitRuns > 0 ? Math.min(100, Math.round((usedRuns / limitRuns) * 100)) : 0,
        tokensRemaining: Math.max(0, limitTokens - usedTokens),
        dailyTokensLimit: limitTokens,
        runsToday: usedRuns,
        dailyRunsLimit: limitRuns,
      };
    }),
    recentInactiveUsers: inactiveRows.map((r) => ({
      id: String(r.id),
      email: String(r.email),
      updatedAt: toIso(r.updated_at as Date | string),
    })),
    day: today,
    monthStart,
  };
}

export async function listAdminUsers(
  now = new Date(),
): Promise<{ users: AdminUserListItem[]; day: string; monthStart: string }> {
  const today = jakartaDay(now);
  const monthStart = jakartaMonthStart(today);
  const sqlClient = getSqlClient();

  const rows = await sqlClient`
    select
      p.id,
      p.email,
      p.role,
      p.created_at,
      l.daily_tokens,
      l.monthly_tokens,
      l.daily_runs,
      l.max_output_tokens,
      l.is_active, l.unlimited, coalesce(a.banned_until > now(),false) as banned,
      exists(select 1 from user_cleanup j where j.target_id=p.id) as cleanup_pending,
      l.updated_at as limits_updated_at,
      coalesce(u_day.tokens_in, 0) as today_tokens_in,
      coalesce(u_day.tokens_out, 0) as today_tokens_out,
      coalesce(u_day.runs, 0) as today_runs,
      coalesce(u_month.tokens_in, 0) as month_tokens_in,
      coalesce(u_month.tokens_out, 0) as month_tokens_out,
      coalesce(u_month.runs, 0) as month_runs
    from profiles p
    left join user_limits l on l.user_id = p.id
    left join lateral (
      select sum(d.tokens_in-d.exempt_in) as tokens_in, sum(d.tokens_out-d.exempt_out) as tokens_out, sum(d.runs-d.exempt_runs) as runs
      from usage_daily d
      where d.user_id = p.id and d.day = ${today}::date
    ) u_day on true
    left join lateral (
      select sum(d.tokens_in-d.exempt_in) as tokens_in, sum(d.tokens_out-d.exempt_out) as tokens_out, sum(d.runs-d.exempt_runs) as runs
      from usage_daily d
      where d.user_id = p.id and d.day >= ${monthStart}::date and d.day <= ${today}::date
    ) u_month on true
    left join auth.users a on a.id=p.id
    order by p.created_at desc, p.email asc
  `;

  const users: AdminUserListItem[] = rows.map((r) => {
    const todayIn = Number(r.today_tokens_in ?? 0);
    const todayOut = Number(r.today_tokens_out ?? 0);
    const monthIn = Number(r.month_tokens_in ?? 0);
    const monthOut = Number(r.month_tokens_out ?? 0);
    const hasLimits = r.daily_tokens !== null && r.daily_tokens !== undefined;

    return {
      id: String(r.id),
      email: String(r.email),
      cleanupPending: Boolean(r.cleanup_pending),
      banned: Boolean(r.banned),
      role: r.role === "admin" ? "admin" : "user",
      createdAt: toIso(r.created_at as Date | string),
      limits: hasLimits
        ? {
            daily_tokens: Number(r.daily_tokens),
            monthly_tokens: Number(r.monthly_tokens),
            daily_runs: Number(r.daily_runs),
            max_output_tokens: Number(r.max_output_tokens),
            unlimited: Boolean(r.unlimited),
            is_active: Boolean(r.is_active),
            updatedAt: toIso(r.limits_updated_at as Date | string),
          }
        : null,
      today: {
        tokensIn: todayIn,
        tokensOut: todayOut,
        totalTokens: todayIn + todayOut,
        runs: Number(r.today_runs ?? 0),
      },
      month: {
        tokensIn: monthIn,
        tokensOut: monthOut,
        totalTokens: monthIn + monthOut,
        runs: Number(r.month_runs ?? 0),
      },
    };
  });

  return { users, day: today, monthStart };
}

export async function getAdminUserDetail(
  userId: string,
  now = new Date(),
): Promise<AdminUserDetail | null> {
  if (!UUID_REGEX.test(userId)) {
    return null;
  }

  const db = getDb();
  const [profile] = await db
    .select({
      id: profiles.id,
      email: profiles.email,
      role: profiles.role,
      createdAt: profiles.createdAt,
      updatedAt: profiles.updatedAt,
    })
    .from(profiles)
    .where(eq(profiles.id, userId))
    .limit(1);

  if (!profile) {
    return null;
  }

  const [limitRow] = await db
    .select({
      dailyTokens: userLimits.dailyTokens,
      monthlyTokens: userLimits.monthlyTokens,
      dailyRuns: userLimits.dailyRuns,
      maxOutputTokens: userLimits.maxOutputTokens,
      unlimited: userLimits.unlimited,
      isActive: userLimits.isActive,
      updatedBy: userLimits.updatedBy,
      updatedAt: userLimits.updatedAt,
    })
    .from(userLimits)
    .where(eq(userLimits.userId, userId))
    .limit(1);

  let updatedByEmail: string | null = null;
  if (limitRow?.updatedBy) {
    const [updater] = await db
      .select({ email: profiles.email })
      .from(profiles)
      .where(eq(profiles.id, limitRow.updatedBy))
      .limit(1);
    updatedByEmail = updater?.email ?? null;
  }

  const today = jakartaDay(now);
  const monthStart = jakartaMonthStart(today);
  const start30 = subtractDaysIso(today, 29);

  const [summaryRow] = await db
    .select({
      tokensInMonth: sql<string>`coalesce(sum(${usageDaily.tokensIn}), 0)`,
      tokensOutMonth: sql<string>`coalesce(sum(${usageDaily.tokensOut}), 0)`,
      runsMonth: sql<string>`coalesce(sum(${usageDaily.runs}), 0)`,
      tokensInToday: sql<string>`coalesce(sum(${usageDaily.tokensIn}) filter (where ${usageDaily.day} = ${today}::date), 0)`,
      tokensOutToday: sql<string>`coalesce(sum(${usageDaily.tokensOut}) filter (where ${usageDaily.day} = ${today}::date), 0)`,
      runsToday: sql<string>`coalesce(sum(${usageDaily.runs}) filter (where ${usageDaily.day} = ${today}::date), 0)`,
    })
    .from(usageDaily)
    .where(
      and(
        eq(usageDaily.userId, userId),
        gte(usageDaily.day, monthStart),
        lte(usageDaily.day, today),
      ),
    );

  const dailyRows = await db
    .select({
      day: usageDaily.day,
      tokensIn: usageDaily.tokensIn,
      tokensOut: usageDaily.tokensOut,
      runs: usageDaily.runs,
    })
    .from(usageDaily)
    .where(
      and(
        eq(usageDaily.userId, userId),
        gte(usageDaily.day, start30),
        lte(usageDaily.day, today),
      ),
    )
    .orderBy(desc(usageDaily.day));

  const auditRows = await db
    .select({
      id: limitAuditLog.id,
      beforeValue: limitAuditLog.beforeValue,
      afterValue: limitAuditLog.afterValue,
      reason: limitAuditLog.reason,
      createdAt: limitAuditLog.createdAt,
      changedByEmail: profiles.email,
    })
    .from(limitAuditLog)
    .innerJoin(profiles, eq(profiles.id, limitAuditLog.changedBy))
    .where(eq(limitAuditLog.userId, userId))
    .orderBy(desc(limitAuditLog.createdAt))
    .limit(50);

  const todayIn = Number(summaryRow?.tokensInToday ?? 0);
  const todayOut = Number(summaryRow?.tokensOutToday ?? 0);
  const monthIn = Number(summaryRow?.tokensInMonth ?? 0);
  const monthOut = Number(summaryRow?.tokensOutMonth ?? 0);

  return {
    profile: {
      id: profile.id,
      email: profile.email,
      role: profile.role === "admin" ? "admin" : "user",
      createdAt: toIso(profile.createdAt),
      updatedAt: toIso(profile.updatedAt),
    },
    limits: limitRow
      ? {
          daily_tokens: limitRow.dailyTokens,
          monthly_tokens: limitRow.monthlyTokens,
          daily_runs: limitRow.dailyRuns,
          max_output_tokens: limitRow.maxOutputTokens,
          unlimited: limitRow.unlimited,
          is_active: limitRow.isActive,
          updatedAt: toIso(limitRow.updatedAt),
          updatedByEmail,
        }
      : null,
    today: {
      tokensIn: todayIn,
      tokensOut: todayOut,
      totalTokens: todayIn + todayOut,
      runs: Number(summaryRow?.runsToday ?? 0),
    },
    month: {
      tokensIn: monthIn,
      tokensOut: monthOut,
      totalTokens: monthIn + monthOut,
      runs: Number(summaryRow?.runsMonth ?? 0),
    },
    last30Days: dailyRows.map((d) => {
      const tIn = Number(d.tokensIn);
      const tOut = Number(d.tokensOut);
      return {
        day: toDateOnly(d.day),
        tokensIn: tIn,
        tokensOut: tOut,
        totalTokens: tIn + tOut,
        runs: Number(d.runs),
      };
    }),
    auditLogs: auditRows.map((a) => ({
      id: a.id,
      beforeValue: a.beforeValue as AdminLimitValues,
      afterValue: a.afterValue as AdminLimitValues,
      reason: a.reason,
      createdAt: toIso(a.createdAt),
      changedByEmail: a.changedByEmail,
    })),
    referenceDay: today,
  };
}

function strictIntSchema(min: number, max: number, label: string) {
  return z
    .string()
    .transform((v) => v.trim())
    .refine((v) => /^\d+$/.test(v), `${label} harus berupa bilangan bulat.`)
    .transform((v) => Number(v))
    .refine(
      (n) => Number.isSafeInteger(n) && n >= min && n <= max,
      `${label} harus berada di antara ${min.toLocaleString("id-ID")} dan ${max.toLocaleString("id-ID")}.`,
    );
}

const AdminLimitsFormSchema = z.object({
  userId: z.string().uuid("ID pengguna tidak valid."),
  daily_tokens: strictIntSchema(0, 1_000_000_000, "Limit token harian"),
  monthly_tokens: strictIntSchema(0, 1_000_000_000, "Limit token bulanan"),
  daily_runs: strictIntSchema(0, 1_000_000, "Limit run harian"),
  max_output_tokens: strictIntSchema(16, 4096, "Maks token output"),
  unlimited: z.enum(["true", "false"]).transform(v => v === "true"),
  is_active: z.enum(["true", "false"]).transform((v) => v === "true"),
  reason: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length <= 300, "Alasan maksimal 300 karakter."),
});

export type ParsedAdminLimitsInput = z.infer<typeof AdminLimitsFormSchema>;

export function parseAdminLimitsFormData(formData: FormData):
  | { ok: true; data: ParsedAdminLimitsInput }
  | { ok: false; message: string; fieldErrors: Record<string, string> } {
  const raw = {
    userId: String(formData.get("userId") ?? ""),
    daily_tokens: String(formData.get("daily_tokens") ?? ""),
    monthly_tokens: String(formData.get("monthly_tokens") ?? ""),
    daily_runs: String(formData.get("daily_runs") ?? ""),
    max_output_tokens: String(formData.get("max_output_tokens") ?? ""),
    unlimited: String(formData.get("unlimited") ?? "false"),
    is_active: String(formData.get("is_active") ?? ""),
    reason: String(formData.get("reason") ?? ""),
  };

  const parsed = AdminLimitsFormSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      ok: false,
      message: "Periksa kembali nilai limit yang diisi.",
      fieldErrors,
    };
  }

  return { ok: true, data: parsed.data };
}

export function isLimitValuesEqual(
  a: AdminLimitValues,
  b: AdminLimitValues,
): boolean {
  return (
    a.daily_tokens === b.daily_tokens &&
    a.monthly_tokens === b.monthly_tokens &&
    a.daily_runs === b.daily_runs &&
    a.max_output_tokens === b.max_output_tokens &&
    !!a.unlimited === !!b.unlimited &&
    a.is_active === b.is_active
  );
}

export async function applyAdminLimitUpdate(params: {
  adminId: string;
  input: ParsedAdminLimitsInput;
}): Promise<
  | { ok: true; noOp: boolean; message: string }
  | { ok: false; code: "NOT_FOUND" | "SELF_DEACTIVATE"; message: string }
> {
  if (params.input.userId.toLowerCase() === params.adminId.toLowerCase() && !params.input.is_active) {
    return {
      ok: false,
      code: "SELF_DEACTIVATE",
      message: "Tidak dapat menonaktifkan akun sendiri.",
    };
  }

  const db = getDb();
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(userLimits)
      .where(eq(userLimits.userId, params.input.userId))
      .for("update")
      .limit(1);

    if (!existing) {
      return {
        ok: false as const,
        code: "NOT_FOUND" as const,
        message: "Data limit akun tidak ditemukan.",
      };
    }

    const before: AdminLimitValues = {
      daily_tokens: existing.dailyTokens,
      monthly_tokens: existing.monthlyTokens,
      daily_runs: existing.dailyRuns,
      max_output_tokens: existing.maxOutputTokens,
      unlimited: existing.unlimited,
      is_active: existing.isActive,
    };

    const after: AdminLimitValues = {
      daily_tokens: params.input.daily_tokens,
      monthly_tokens: params.input.monthly_tokens,
      daily_runs: params.input.daily_runs,
      max_output_tokens: params.input.max_output_tokens,
      unlimited: params.input.unlimited,
      is_active: params.input.is_active,
    };

    if (isLimitValuesEqual(before, after)) {
      return {
        ok: true as const,
        noOp: true,
        message: "Tidak ada perubahan.",
      };
    }

    await tx
      .update(userLimits)
      .set({
        dailyTokens: after.daily_tokens,
        monthlyTokens: after.monthly_tokens,
        dailyRuns: after.daily_runs,
        maxOutputTokens: after.max_output_tokens,
        unlimited: after.unlimited,
        isActive: after.is_active,
        updatedBy: params.adminId,
        updatedAt: new Date(),
      })
      .where(eq(userLimits.userId, params.input.userId));

    await tx.insert(limitAuditLog).values({
      userId: params.input.userId,
      changedBy: params.adminId,
      beforeValue: before,
      afterValue: after,
      reason: params.input.reason ? params.input.reason : null,
    });

    return {
      ok: true as const,
      noOp: false,
      message: "Limit akun diperbarui.",
    };
  });
}
