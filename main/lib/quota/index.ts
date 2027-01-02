import {
  QuotaError,
  computeInputEstimate,
  evaluateReserve,
  getUsageSummary,
  incrementRun,
  reconcileLlmUsage,
  releaseReservation,
  reserveLlmCall,
  type QuotaReservation,
  type ReserveEvaluation,
  type UsageSummary,
} from "@/lib/db/repositories/usage";
import { getLimits } from "@/lib/db/repositories/limits";
import { AppApiError, isDbConnectionError } from "@/lib/api-error";

export {
  QuotaError,
  computeInputEstimate,
  evaluateReserve,
  type QuotaReservation,
  type ReserveEvaluation,
  type UsageSummary,
};

export type UsageTokens = {
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
};

export type QuotaSnapshot = {
  unlimited?: boolean;
  daily_tokens_used: number;
  daily_tokens_limit: number;
  monthly_tokens_used: number;
  monthly_tokens_limit: number;
  remaining_daily_tokens: number;
  remaining_monthly_tokens: number;
};

export type QuotaManager = {
  getLimits: (userId: string) => Promise<{
    daily_tokens: number;
    monthly_tokens: number;
    daily_runs: number;
    max_output_tokens: number;
    unlimited?: boolean;
    is_active: boolean;
  } | null>;
  getUsageSummary: (userId: string, now?: Date) => Promise<UsageSummary>;
  incrementRun: (
    userId: string,
    dailyRuns: number,
    now?: Date,
  ) => Promise<{ ok: boolean; runs: number; day: string }>;
  reserveLlmCall: (params: {
    userId: string;
    inputChars: number;
    now?: Date;
  }) => Promise<QuotaReservation>;
  reconcileLlmUsage: (params: {
    userId: string;
    day: string;
    inputEstimate: number;
    reserveOutput: number;
    actualInput: number;
    actualOutput: number;
  }) => Promise<{ dailyTokensUsed: number; monthlyTokensUsed: number }>;
  releaseReservation: (params: {
    userId: string;
    day: string;
    inputEstimate: number;
    reserveOutput: number;
  }) => Promise<void>;
};

export function createDbQuotaManager(
  db?: import("@/lib/db/repositories/workspaces").DbOrTx,
): QuotaManager {
  return {
    getLimits: async (userId) => {
      const row = await getLimits(userId, db);
      if (!row) return null;
      return {
        daily_tokens: row.dailyTokens,
        monthly_tokens: row.monthlyTokens,
        daily_runs: row.dailyRuns,
        max_output_tokens: row.maxOutputTokens,
        unlimited: row.unlimited,
        is_active: row.isActive,
      };
    },
    getUsageSummary: (id, now) => getUsageSummary(id, now, db),
    incrementRun: (id, limit, now) => incrementRun(id, limit, now, db),
    reserveLlmCall,
    reconcileLlmUsage,
    releaseReservation,
  };
}

export async function preFlightCheckAndIncrementRun(params: {
  userId: string;
  isLlmMode: boolean;
  now?: Date;
  manager?: QuotaManager;
}): Promise<{ day: string; runs: number }> {
  const manager = params.manager ?? createDbQuotaManager();
  try {
    const limits = await manager.getLimits(params.userId);
    if (!limits) {
      throw new AppApiError(
        "INTERNAL_ERROR",
        "Konfigurasi limit pengguna tidak ditemukan.",
        500,
      );
    }

    if (!limits.is_active) {
      throw new QuotaError(
        "ACCOUNT_INACTIVE",
        "Akun tidak aktif. Hubungi admin untuk mengaktifkan kembali.",
        403,
      );
    }

    if (params.isLlmMode && !limits.unlimited) {
      const summary = await manager.getUsageSummary(params.userId, params.now);
      const remainingToday = limits.daily_tokens - summary.daily.total_tokens;
      const remainingMonth =
        limits.monthly_tokens - summary.monthly.total_tokens;

      if (limits.daily_tokens === 0 || remainingToday <= 0) {
        throw new QuotaError(
          "DAILY_TOKEN_LIMIT",
          "Kuota token harian habis. Coba lagi besok (WIB) atau hubungi admin.",
          429,
        );
      }
      if (limits.monthly_tokens === 0 || remainingMonth <= 0) {
        throw new QuotaError(
          "MONTHLY_TOKEN_LIMIT",
          "Kuota token bulanan habis. Coba lagi bulan depan (WIB) atau hubungi admin.",
          429,
        );
      }
    }

    const inc = await manager.incrementRun(
      params.userId,
      limits.unlimited ? 2147483647 : limits.daily_runs,
      params.now,
    );
    if (!inc.ok) {
      throw new QuotaError(
        "DAILY_RUN_LIMIT",
        "Batas run agen harian tercapai. Coba lagi besok (WIB) atau hubungi admin.",
        429,
      );
    }

    return { day: inc.day, runs: inc.runs };
  } catch (err) {
    if (err instanceof AppApiError) {
      throw err;
    }
    if (isDbConnectionError(err)) {
      throw new AppApiError(
        "DB_UNAVAILABLE",
        "Layanan kuota sedang tidak tersedia. Coba beberapa saat lagi.",
        503,
      );
    }
    throw err;
  }
}

export function buildQuotaSnapshot(params: {
  limits: { daily_tokens: number; monthly_tokens: number; unlimited?: boolean };
  dailyTokensUsed: number;
  monthlyTokensUsed: number;
}): QuotaSnapshot {
  return {
    ...(params.limits.unlimited ? { unlimited: true } : {}),
    daily_tokens_used: params.dailyTokensUsed,
    daily_tokens_limit: params.limits.daily_tokens,
    monthly_tokens_used: params.monthlyTokensUsed,
    monthly_tokens_limit: params.limits.monthly_tokens,
    remaining_daily_tokens: Math.max(
      0,
      params.limits.daily_tokens - params.dailyTokensUsed,
    ),
    remaining_monthly_tokens: Math.max(
      0,
      params.limits.monthly_tokens - params.monthlyTokensUsed,
    ),
  };
}

export function buildUsageResponsePayload(params: {
  profile: { id: string; email: string; role: string };
  workspaceId: string;
  limits: {
    daily_tokens: number;
    monthly_tokens: number;
    daily_runs: number;
    max_output_tokens: number;
    unlimited?: boolean;
    is_active: boolean;
  };
  usage: UsageSummary;
}) {
  return {
    profile: params.profile,
    workspaceId: params.workspaceId,
    limits: params.limits,
    usage: params.usage,
    remaining: {
      daily_tokens: Math.max(
        0,
        params.limits.daily_tokens - params.usage.daily.total_tokens,
      ),
      monthly_tokens: Math.max(
        0,
        params.limits.monthly_tokens - params.usage.monthly.total_tokens,
      ),
      daily_runs: Math.max(
        0,
        params.limits.daily_runs - params.usage.daily.runs,
      ),
    },
  };
}
