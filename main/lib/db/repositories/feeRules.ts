import { eq } from "drizzle-orm";
import { toNumericString, toRupiahNumber } from "@/lib/db/mappers";
import { feeRules, type FeeRuleRow } from "@/lib/db/schema";
import type { DbOrTx, DbTx } from "./workspaces";

export async function getFeeRule(
  db: DbOrTx,
  workspaceId: string,
): Promise<FeeRuleRow | null> {
  const [row] = await db
    .select()
    .from(feeRules)
    .where(eq(feeRules.workspaceId, workspaceId))
    .limit(1);
  return row ?? null;
}

export async function updateFeeRulePercent(
  tx: DbTx,
  workspaceId: string,
  feePercent: number,
): Promise<{ beforePercent: number; afterPercent: number; row: FeeRuleRow }> {
  const existing = await getFeeRule(tx, workspaceId);
  const beforePercent = existing ? toRupiahNumber(existing.feePercent) : 8;
  const afterPercent = Number(feePercent.toFixed(2));
  const now = new Date();

  const [row] = await tx
    .insert(feeRules)
    .values({
      workspaceId,
      channel: existing?.channel ?? "Marketplace Default",
      feePercent: toNumericString(afterPercent),
      fixedFee: existing?.fixedFee ?? "0.00",
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: feeRules.workspaceId,
      set: {
        feePercent: toNumericString(afterPercent),
        updatedAt: now,
      },
    })
    .returning();

  return { beforePercent, afterPercent, row };
}

export async function restoreFeeRulePercent(
  tx: DbTx,
  workspaceId: string,
  feePercent: number,
): Promise<void> {
  await updateFeeRulePercent(tx, workspaceId, feePercent);
}
