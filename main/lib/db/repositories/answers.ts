import { and, eq } from "drizzle-orm";
import { userAnswers } from "@/lib/db/schema";
import type { DbOrTx } from "./workspaces";

export async function saveAnswerOnce(
  db: DbOrTx,
  input: {
    workspaceId: string;
    threadId: string;
    questionId: string;
    field: string;
    answer: unknown;
    answeredBy: string | null;
  },
): Promise<{ answer: unknown; existed: boolean }> {
  const [inserted] = await db
    .insert(userAnswers)
    .values({
      workspaceId: input.workspaceId,
      threadId: input.threadId,
      questionId: input.questionId,
      field: input.field,
      answer: input.answer ?? null,
      answeredBy: input.answeredBy,
      createdAt: new Date(),
    })
    .onConflictDoNothing({
      target: [userAnswers.threadId, userAnswers.questionId],
    })
    .returning({ answer: userAnswers.answer });

  if (inserted) {
    return { answer: inserted.answer, existed: false };
  }

  const [existing] = await db
    .select({ answer: userAnswers.answer })
    .from(userAnswers)
    .where(
      and(
        eq(userAnswers.threadId, input.threadId),
        eq(userAnswers.questionId, input.questionId),
      ),
    )
    .limit(1);

  return {
    answer: existing ? existing.answer : input.answer,
    existed: Boolean(existing),
  };
}
