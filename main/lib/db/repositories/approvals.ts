import { eq } from "drizzle-orm";
import { AppApiError } from "@/lib/api-error";
import { isPgUniqueViolation, toIso } from "@/lib/db/mappers";
import {
  approvalDecisions,
  type ApprovalDecisionRow,
} from "@/lib/db/schema";
import type { ApprovalDecision } from "@/lib/analysis";
import type { DbOrTx, DbTx } from "./workspaces";

export async function findApprovalByActionId(
  db: DbOrTx,
  actionId: string,
): Promise<ApprovalDecisionRow | null> {
  const [row] = await db
    .select()
    .from(approvalDecisions)
    .where(eq(approvalDecisions.actionId, actionId))
    .limit(1);
  return row ?? null;
}

export async function insertApprovalDecision(
  tx: DbTx,
  input: {
    workspaceId: string;
    actionId: string;
    decidedBy: string;
    decision: "setuju" | "ubah" | "tolak";
    finalParameters?: Record<string, string | number>;
    note?: string;
  },
): Promise<ApprovalDecision> {
  try {
    const [row] = await tx
      .insert(approvalDecisions)
      .values({
        workspaceId: input.workspaceId,
        actionId: input.actionId,
        decidedBy: input.decidedBy,
        decision: input.decision,
        finalParameters: input.finalParameters ?? null,
        note: input.note ?? null,
      })
      .returning();

    return {
      id: row.id,
      actionId: row.actionId,
      decision: row.decision as ApprovalDecision["decision"],
      ...(row.finalParameters
        ? {
            parameterFinal: row.finalParameters as Record<string, string | number>,
          }
        : {}),
      ...(row.note ? { catatan: row.note } : {}),
      decidedAt: toIso(row.decidedAt),
    };
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      throw new AppApiError(
        "ACTION_ALREADY_DECIDED",
        "Usulan ini sudah diputuskan sebelumnya.",
        409,
      );
    }
    throw err;
  }
}
