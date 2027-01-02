import { and, eq, gte, lte, sql } from "drizzle-orm";
import { AppApiError } from "@/lib/api-error";
import { getDb } from "@/lib/db/client";
import { usageDaily, userLimits, type UserLimit } from "@/lib/db/schema";
import { jakartaDay, jakartaMonth, jakartaMonthStart } from "@/lib/time";

export type UsageSummary = {
  day: string;
  month: string;
  daily: {
    tokens_in: number;
    tokens_out: number;
    total_tokens: number;
    runs: number;
  };
  monthly: {
    tokens_in: number;
    tokens_out: number;
    total_tokens: number;
    runs: number;
  };
};

export type ReserveEvaluation = {
  inputEstimate: number;
  reserveOutput: number;
  reserveTotal: number;
  remainingToday: number;
  remainingMonth: number;
};

export type QuotaReservation = {
  day: string;
  inputEstimate: number;
  reserveOutput: number;
  limits: {
    daily_tokens: number;
    monthly_tokens: number;
    daily_runs: number;
    max_output_tokens: number;
    unlimited?: boolean;
    is_active: boolean;
  };
};

export class QuotaError extends AppApiError {
  constructor(
    code:
      | "ACCOUNT_INACTIVE"
      | "DAILY_RUN_LIMIT"
      | "DAILY_TOKEN_LIMIT"
      | "MONTHLY_TOKEN_LIMIT"
      | "QUOTA_EXCEEDED",
    message: string,
    status: 403 | 429 = 429,
  ) {
    super(code, message, status);
    this.name = "QuotaError";
  }
}

export function computeInputEstimate(inputChars: number): number {
  return Math.ceil(Math.max(0, inputChars) / 3) + 32;
}

export function evaluateReserve(params: {
  limits: {
    daily_tokens: number;
    monthly_tokens: number;
    max_output_tokens: number;
    unlimited?: boolean;
    is_active: boolean;
  };
  usedToday: number;
  usedMonth: number;
  inputChars: number;
  exhaustedCode?:
    "QUOTA_EXCEEDED" | "DAILY_TOKEN_LIMIT" | "MONTHLY_TOKEN_LIMIT";
}): ReserveEvaluation {
  if (!params.limits.is_active) {
    throw new QuotaError(
      "ACCOUNT_INACTIVE",
      "Akun tidak aktif. Hubungi admin untuk mengaktifkan kembali.",
      403,
    );
  }

  if (params.limits.unlimited) {
    const inputEstimate = computeInputEstimate(params.inputChars);
    const reserveOutput = params.limits.max_output_tokens;
    return {
      inputEstimate,
      reserveOutput,
      reserveTotal: inputEstimate + reserveOutput,
      remainingToday: Infinity,
      remainingMonth: Infinity,
    };
  }
  const remainingToday = params.limits.daily_tokens - params.usedToday;
  const remainingMonth = params.limits.monthly_tokens - params.usedMonth;

  if (params.limits.daily_tokens === 0 || remainingToday <= 0) {
    throw new QuotaError(
      "DAILY_TOKEN_LIMIT",
      "Kuota token harian habis. Coba lagi besok (WIB) atau hubungi admin.",
      429,
    );
  }

  if (params.limits.monthly_tokens === 0 || remainingMonth <= 0) {
    throw new QuotaError(
      "MONTHLY_TOKEN_LIMIT",
      "Kuota token bulanan habis. Coba lagi bulan depan (WIB) atau hubungi admin.",
      429,
    );
  }

  const remaining = Math.min(remainingToday, remainingMonth);
  const inputEstimate = computeInputEstimate(params.inputChars);
  const reserveOutput = Math.min(
    params.limits.max_output_tokens,
    remaining - inputEstimate,
  );

  if (reserveOutput < 16) {
    throw new QuotaError(
      params.exhaustedCode ?? "QUOTA_EXCEEDED",
      "Sisa kuota token tidak cukup untuk panggilan model berikutnya.",
      429,
    );
  }

  return {
    inputEstimate,
    reserveOutput,
    reserveTotal: inputEstimate + reserveOutput,
    remainingToday,
    remainingMonth,
  };
}

function toLimitDto(row: UserLimit) {
  return {
    daily_tokens: row.dailyTokens,
    monthly_tokens: row.monthlyTokens,
    daily_runs: row.dailyRuns,
    max_output_tokens: row.maxOutputTokens,
    unlimited: row.unlimited,
    is_active: row.isActive,
  };
}

export async function getUsageSummary(
  userId: string,
  now = new Date(),
  db: import("./workspaces").DbOrTx = getDb(),
): Promise<UsageSummary> {
  const day = jakartaDay(now);
  const monthStart = jakartaMonthStart(day);
  const [row] = await db
    .select({
      tokensInMonth: sql<string>`coalesce(sum(${usageDaily.tokensIn} - ${usageDaily.exemptIn}), 0)`,
      tokensOutMonth: sql<string>`coalesce(sum(${usageDaily.tokensOut} - ${usageDaily.exemptOut}), 0)`,
      runsMonth: sql<string>`coalesce(sum(${usageDaily.runs} - ${usageDaily.exemptRuns}), 0)`,
      tokensInToday: sql<string>`coalesce(sum(${usageDaily.tokensIn} - ${usageDaily.exemptIn}) filter (where ${usageDaily.day} = ${day}::date), 0)`,
      tokensOutToday: sql<string>`coalesce(sum(${usageDaily.tokensOut} - ${usageDaily.exemptOut}) filter (where ${usageDaily.day} = ${day}::date), 0)`,
      runsToday: sql<string>`coalesce(sum(${usageDaily.runs} - ${usageDaily.exemptRuns}) filter (where ${usageDaily.day} = ${day}::date), 0)`,
    })
    .from(usageDaily)
    .where(
      and(
        eq(usageDaily.userId, userId),
        gte(usageDaily.day, monthStart),
        lte(usageDaily.day, day),
      ),
    );

  const tokensInToday = Number(row?.tokensInToday ?? 0);
  const tokensOutToday = Number(row?.tokensOutToday ?? 0);
  const runsToday = Number(row?.runsToday ?? 0);
  const tokensInMonth = Number(row?.tokensInMonth ?? 0);
  const tokensOutMonth = Number(row?.tokensOutMonth ?? 0);
  const runsMonth = Number(row?.runsMonth ?? 0);

  return {
    day,
    month: jakartaMonth(day),
    daily: {
      tokens_in: tokensInToday,
      tokens_out: tokensOutToday,
      total_tokens: tokensInToday + tokensOutToday,
      runs: runsToday,
    },
    monthly: {
      tokens_in: tokensInMonth,
      tokens_out: tokensOutMonth,
      total_tokens: tokensInMonth + tokensOutMonth,
      runs: runsMonth,
    },
  };
}

export async function incrementRun(
  userId: string,
  dailyRuns: number,
  now = new Date(),
  db: import("./workspaces").DbOrTx = getDb(),
): Promise<{ ok: boolean; runs: number; day: string }> {
  const day = jakartaDay(now);
  if (dailyRuns <= 0) {
    return { ok: false, runs: 0, day };
  }

  const [row] = await db
    .insert(usageDaily)
    .values({
      userId,
      day,
      runs: 1,
      tokensIn: 0,
      tokensOut: 0,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [usageDaily.userId, usageDaily.day],
      set: {
        runs: sql`${usageDaily.runs} + 1`,
        updatedAt: new Date(),
      },
      setWhere: sql`${usageDaily.runs} - ${usageDaily.exemptRuns} < ${dailyRuns}`,
    })
    .returning({
      runs: sql<number>`${usageDaily.runs} - ${usageDaily.exemptRuns}`,
    });

  if (!row) {
    return { ok: false, runs: dailyRuns, day };
  }

  return { ok: true, runs: row.runs, day };
}

export async function reserveLlmCall(params: {
  userId: string;
  inputChars: number;
  now?: Date;
}): Promise<QuotaReservation> {
  const day = jakartaDay(params.now ?? new Date());
  const monthStart = jakartaMonthStart(day);
  const db = getDb();

  return db.transaction(async (tx) => {
    // Serialize concurrent quota reservations per user across serverless instances.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${params.userId}::text || ':quota', 0))`,
    );

    const [limitRow] = await tx
      .select()
      .from(userLimits)
      .where(eq(userLimits.userId, params.userId))
      .limit(1);

    if (!limitRow) {
      throw new AppApiError(
        "INTERNAL_ERROR",
        "Konfigurasi limit pengguna tidak ditemukan.",
        500,
      );
    }

    const limits = toLimitDto(limitRow);

    const [usageRow] = await tx
      .select({
        usedToday: sql<string>`coalesce(sum(case when ${usageDaily.day} = ${day}::date then ${usageDaily.tokensIn} + ${usageDaily.tokensOut} - ${usageDaily.exemptIn} - ${usageDaily.exemptOut} else 0 end), 0)`,
        usedMonth: sql<string>`coalesce(sum(case when ${usageDaily.day} >= ${monthStart}::date and ${usageDaily.day} <= ${day}::date then ${usageDaily.tokensIn} + ${usageDaily.tokensOut} - ${usageDaily.exemptIn} - ${usageDaily.exemptOut} else 0 end), 0)`,
      })
      .from(usageDaily)
      .where(
        and(
          eq(usageDaily.userId, params.userId),
          gte(usageDaily.day, monthStart),
          lte(usageDaily.day, day),
        ),
      );

    const usedToday = Number(usageRow?.usedToday ?? 0);
    const usedMonth = Number(usageRow?.usedMonth ?? 0);

    const evaluated = evaluateReserve({
      limits,
      usedToday,
      usedMonth,
      inputChars: params.inputChars,
    });

    await tx
      .insert(usageDaily)
      .values({
        userId: params.userId,
        day,
        pendingIn: evaluated.inputEstimate,
        pendingOut: evaluated.reserveOutput,
        tokensIn: evaluated.inputEstimate,
        tokensOut: evaluated.reserveOutput,
        runs: 0,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [usageDaily.userId, usageDaily.day],
        set: {
          pendingIn: sql`${usageDaily.pendingIn} + ${evaluated.inputEstimate}`,
          pendingOut: sql`${usageDaily.pendingOut} + ${evaluated.reserveOutput}`,
          tokensIn: sql`${usageDaily.tokensIn} + ${evaluated.inputEstimate}`,
          tokensOut: sql`${usageDaily.tokensOut} + ${evaluated.reserveOutput}`,
          updatedAt: new Date(),
        },
      });

    return {
      day,
      inputEstimate: evaluated.inputEstimate,
      reserveOutput: evaluated.reserveOutput,
      limits,
    };
  });
}

export async function reconcileLlmUsage(params: {
  userId: string;
  day: string;
  inputEstimate: number;
  reserveOutput: number;
  actualInput: number;
  actualOutput: number;
}): Promise<{
  dailyTokensUsed: number;
  monthlyTokensUsed: number;
}> {
  const deltaIn = Math.round(params.actualInput - params.inputEstimate);
  const deltaOut = Math.round(params.actualOutput - params.reserveOutput);
  const monthStart = jakartaMonthStart(params.day);
  const db = getDb();

  await db
    .insert(usageDaily)
    .values({
      userId: params.userId,
      day: params.day,
      tokensIn: Math.max(0, deltaIn),
      tokensOut: Math.max(0, deltaOut),
      runs: 0,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [usageDaily.userId, usageDaily.day],
      set: {
        pendingIn: sql`greatest(0, ${usageDaily.pendingIn} - ${params.inputEstimate})`,
        pendingOut: sql`greatest(0, ${usageDaily.pendingOut} - ${params.reserveOutput})`,
        tokensIn: sql`greatest(0, ${usageDaily.tokensIn} + ${deltaIn})`,
        tokensOut: sql`greatest(0, ${usageDaily.tokensOut} + ${deltaOut})`,
        updatedAt: new Date(),
      },
    });

  const [row] = await db
    .select({
      dailyUsed: sql<string>`coalesce(sum(case when ${usageDaily.day} = ${params.day}::date then ${usageDaily.tokensIn} + ${usageDaily.tokensOut} - ${usageDaily.exemptIn} - ${usageDaily.exemptOut} else 0 end), 0)`,
      monthlyUsed: sql<string>`coalesce(sum(case when ${usageDaily.day} >= ${monthStart}::date and ${usageDaily.day} <= ${params.day}::date then ${usageDaily.tokensIn} + ${usageDaily.tokensOut} - ${usageDaily.exemptIn} - ${usageDaily.exemptOut} else 0 end), 0)`,
    })
    .from(usageDaily)
    .where(
      and(
        eq(usageDaily.userId, params.userId),
        gte(usageDaily.day, monthStart),
        lte(usageDaily.day, params.day),
      ),
    );

  return {
    dailyTokensUsed: Number(row?.dailyUsed ?? 0),
    monthlyTokensUsed: Number(row?.monthlyUsed ?? 0),
  };
}

export async function releaseReservation(params: {
  userId: string;
  day: string;
  inputEstimate: number;
  reserveOutput: number;
}): Promise<void> {
  const db = getDb();
  await db
    .update(usageDaily)
    .set({
      pendingIn: sql`greatest(0, ${usageDaily.pendingIn} - ${params.inputEstimate})`,
      pendingOut: sql`greatest(0, ${usageDaily.pendingOut} - ${params.reserveOutput})`,
      tokensIn: sql`greatest(0, ${usageDaily.tokensIn} - ${Math.max(0, params.inputEstimate)})`,
      tokensOut: sql`greatest(0, ${usageDaily.tokensOut} - ${Math.max(0, params.reserveOutput)})`,
      updatedAt: new Date(),
    })
    .where(
      and(eq(usageDaily.userId, params.userId), eq(usageDaily.day, params.day)),
    );
}
