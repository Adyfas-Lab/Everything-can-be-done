import { z } from "zod";
import { AppApiError } from "@/lib/api-error";

export const DecisionResumeSchema = z.object({
  kind: z.literal("decision"),
  decision_id: z.string().min(1).optional(),
  answer: z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.array(z.string()),
    z.record(z.string(), z.unknown()),
  ]),
  approved: z.boolean().optional(),
  note: z.string().max(500).optional(),
});

export const QuestionResumeSchema = z.object({
  kind: z.literal("question"),
  question_id: z.string().min(1).optional(),
  decision_id: z.string().min(1).optional(),
  answer: z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.array(z.string()),
  ]),
});

export const ApprovalResumeSchema = z.object({
  kind: z.literal("approval"),
  action_id: z.string().uuid().optional(),
  decision_id: z.string().min(1).optional(),
  decision: z.enum(["approve", "reject", "setuju", "ubah", "tolak"]),
  parameter_final: z
    .record(z.string(), z.union([z.string(), z.number()]))
    .optional(),
  catatan: z.string().max(500).optional(),
  note: z.string().max(500).optional(),
});

export const ResumePayloadSchema = z.union([
  DecisionResumeSchema,
  QuestionResumeSchema,
  ApprovalResumeSchema,
]);

export type ResumePayload = z.infer<typeof ResumePayloadSchema>;

export function normalizeResumePayload(
  payload: ResumePayload,
  pendingInterrupts: unknown[],
): unknown {
  if (pendingInterrupts.length === 0) {
    throw new AppApiError(
      "THREAD_NOT_INTERRUPTED",
      "This conversation is not waiting for input or approval.",
      409,
    );
  }

  const approval = pendingInterrupts.find(
    (item) => (item as { kind?: string })?.kind === "approval",
  ) as { decision_id?: string; target?: string; scope?: string } | undefined;
  if (approval || payload.kind === "approval") {
    if (
      !approval ||
      payload.kind !== "approval" ||
      approval.decision_id !== payload.decision_id
    )
      throw new AppApiError(
        "VALIDATION_ERROR",
        "Persetujuan tidak sesuai permintaan aktif.",
        409,
      );
  }
  if (payload.kind === "decision") {
    if (payload.decision_id) {
      const matched = pendingInterrupts.some((item) => {
        if (!item || typeof item !== "object") return false;
        return (item as Record<string, unknown>).decision_id === payload.decision_id;
      });
      if (!matched) {
        throw new AppApiError(
          "VALIDATION_ERROR",
          "decision_id does not match the pending decision.",
          400,
        );
      }
    }
    return {
      ...(payload.decision_id?.startsWith("records:") ||
      payload.decision_id?.startsWith("source:")
        ? { decision_id: payload.decision_id }
        : {}),
      answer: payload.answer,
      approved: payload.approved,
      note: payload.note,
    };
  }

  if (payload.kind === "question") {
    const id = payload.decision_id ?? payload.question_id;
    if (id) {
      const matched = pendingInterrupts.some((item) => {
        if (!item || typeof item !== "object") return false;
        const rec = item as Record<string, unknown>;
        return rec.decision_id === id || rec.question_id === id;
      });
      if (!matched) {
        throw new AppApiError(
          "VALIDATION_ERROR",
          "question_id does not match the pending question.",
          400,
        );
      }
    }
    return { answer: payload.answer };
  }

  const approved =
    payload.decision === "approve" || payload.decision === "setuju";
  return {
    ...(approval?.decision_id
      ? {
          decision_id: approval.decision_id,
          target: approval.target,
          scope: approval.scope,
        }
      : {}),
    decision: payload.decision,
    approved,
    ...(payload.parameter_final !== undefined
      ? { parameter_final: payload.parameter_final }
      : {}),
    ...((payload.note ?? payload.catatan)
      ? { note: payload.note ?? payload.catatan }
      : {}),
  };
}
