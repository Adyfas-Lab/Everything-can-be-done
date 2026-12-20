import { z } from "zod";
import { AppApiError } from "@/lib/api-error";

export const QuestionResumeSchema = z.object({
  kind: z.literal("question"),
  question_id: z.string().min(1).optional(),
  answer: z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.array(z.string()),
  ]),
});

export const ApprovalResumeSchema = z.object({
  kind: z.literal("approval"),
  action_id: z.string().uuid(),
  decision: z.enum(["setuju", "ubah", "tolak"]),
  parameter_final: z
    .record(z.string(), z.union([z.string(), z.number()]))
    .optional(),
  catatan: z.string().max(500).optional(),
});

export const ResumePayloadSchema = z.discriminatedUnion("kind", [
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
      "Percakapan ini tidak sedang menunggu input atau persetujuan.",
      409,
    );
  }

  if (payload.kind === "question") {
    if (payload.question_id) {
      const matched = pendingInterrupts.some((item) => {
        if (!item || typeof item !== "object") return false;
        const rec = item as Record<string, unknown>;
        return (
          rec.type === "question" && rec.question_id === payload.question_id
        );
      });
      if (!matched) {
        throw new AppApiError(
          "VALIDATION_ERROR",
          "question_id tidak cocok dengan pertanyaan yang sedang menunggu jawaban.",
          400,
        );
      }
    }
    return payload.answer;
  }

  return {
    decision: payload.decision,
    ...(payload.parameter_final !== undefined
      ? { parameter_final: payload.parameter_final }
      : {}),
    ...(payload.catatan !== undefined ? { catatan: payload.catatan } : {}),
  };
}
