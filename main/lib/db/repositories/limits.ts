import { eq } from "drizzle-orm";
import { z } from "zod";
import { AppApiError } from "@/lib/api-error";
import { getDb } from "@/lib/db/client";
import {
  limitAuditLog,
  userLimits,
  type LimitAuditLogRow,
  type UserLimit,
} from "@/lib/db/schema";

export const UpdateLimitsPatchSchema = z.object({
  daily_tokens: z.number().int().min(0).max(1_000_000_000).optional(),
  monthly_tokens: z.number().int().min(0).max(1_000_000_000).optional(),
  daily_runs: z.number().int().min(0).max(1_000_000).optional(),
  max_output_tokens: z.number().int().min(16).max(4096).optional(),
  is_active: z.boolean().optional(),
  reason: z.string().trim().max(300).optional(),
});

export type UpdateLimitsPatch = z.infer<typeof UpdateLimitsPatchSchema>;

export type LimitSnapshot = {
  daily_tokens: number;
  monthly_tokens: number;
  daily_runs: number;
  max_output_tokens: number;
  is_active: boolean;
};

export function toLimitSnapshot(row: Omit<UserLimit, "unlimited" | "sessionsRevokedAt">): LimitSnapshot {
  return {
    daily_tokens: row.dailyTokens,
    monthly_tokens: row.monthlyTokens,
    daily_runs: row.dailyRuns,
    max_output_tokens: row.maxOutputTokens,
    is_active: row.isActive,
  };
}

export function validateAdminLimitUpdate(params: {
  targetUserId: string;
  changedBy: string;
  patch: UpdateLimitsPatch;
}): UpdateLimitsPatch {
  const parsed = UpdateLimitsPatchSchema.safeParse(params.patch);
  if (!parsed.success) {
    throw new AppApiError(
      "VALIDATION_ERROR",
      "Nilai limit tidak valid.",
      400,
      parsed.error.flatten(),
    );
  }

  if (
    params.targetUserId === params.changedBy &&
    parsed.data.is_active === false
  ) {
    throw new AppApiError(
      "VALIDATION_ERROR",
      "Admin tidak boleh menonaktifkan akunnya sendiri.",
      400,
    );
  }

  return parsed.data;
}

export async function getLimits(userId: string, db: import("./workspaces").DbOrTx = getDb()): Promise<UserLimit | null> {
  const [row] = await db
    .select()
    .from(userLimits)
    .where(eq(userLimits.userId, userId))
    .limit(1);
  return row ?? null;
}

export async function updateLimits(params: {
  targetUserId: string;
  changedBy: string;
  patch: UpdateLimitsPatch;
  reason?: string;
}): Promise<{ limits: UserLimit; audit: LimitAuditLogRow }> {
  const validated = validateAdminLimitUpdate({
    targetUserId: params.targetUserId,
    changedBy: params.changedBy,
    patch: { ...params.patch, reason: params.reason ?? params.patch.reason },
  });

  const db = getDb();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(userLimits)
      .where(eq(userLimits.userId, params.targetUserId))
      .for("update")
      .limit(1);

    if (!existing) {
      throw new AppApiError(
        "VALIDATION_ERROR",
        "Data limit untuk pengguna tidak ditemukan.",
        404,
      );
    }

    const before = toLimitSnapshot(existing);
    const nextDailyTokens = validated.daily_tokens ?? existing.dailyTokens;
    const nextMonthlyTokens =
      validated.monthly_tokens ?? existing.monthlyTokens;
    const nextDailyRuns = validated.daily_runs ?? existing.dailyRuns;
    const nextMaxOutputTokens =
      validated.max_output_tokens ?? existing.maxOutputTokens;
    const nextIsActive = validated.is_active ?? existing.isActive;

    const after: LimitSnapshot = {
      daily_tokens: nextDailyTokens,
      monthly_tokens: nextMonthlyTokens,
      daily_runs: nextDailyRuns,
      max_output_tokens: nextMaxOutputTokens,
      is_active: nextIsActive,
    };

    const [updated] = await tx
      .update(userLimits)
      .set({
        dailyTokens: nextDailyTokens,
        monthlyTokens: nextMonthlyTokens,
        dailyRuns: nextDailyRuns,
        maxOutputTokens: nextMaxOutputTokens,
        isActive: nextIsActive,
        updatedBy: params.changedBy,
        updatedAt: new Date(),
      })
      .where(eq(userLimits.userId, params.targetUserId))
      .returning();

    const [audit] = await tx
      .insert(limitAuditLog)
      .values({
        userId: params.targetUserId,
        changedBy: params.changedBy,
        beforeValue: before,
        afterValue: after,
        reason: validated.reason || null,
      })
      .returning();

    return { limits: updated, audit };
  });
}
