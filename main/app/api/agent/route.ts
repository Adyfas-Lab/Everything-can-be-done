import { z } from "zod";
import { hasLlmCredentials, invokeAgent, resumeAgent } from "@/lib/agent";

const InvokeSchema = z.object({
  threadId: z.string().min(1).optional(),
  workspaceId: z.string().min(1).optional(),
  message: z.string().trim().min(1),
});

const ResumeSchema = z.object({
  threadId: z.string().min(1),
  resume: z.unknown().refine((val) => val !== undefined, {
    message: "resume wajib diisi",
  }),
});

const RequestSchema = z.union([InvokeSchema, ResumeSchema]);

export async function GET() {
  return Response.json({
    status: "ok",
    engine: "@langchain/langgraph",
    mode: hasLlmCredentials() ? "llm" : "mock",
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Body JSON tidak valid." },
      { status: 400 },
    );
  }

  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Payload tidak valid.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    if ("message" in parsed.data) {
      const result = await invokeAgent({
        threadId: parsed.data.threadId ?? crypto.randomUUID(),
        workspaceId: parsed.data.workspaceId ?? "default",
        message: parsed.data.message,
      });
      return Response.json(result);
    }

    const result = await resumeAgent({
      threadId: parsed.data.threadId,
      resume: parsed.data.resume,
    });
    return Response.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Terjadi kesalahan pada agen.";
    return Response.json({ error: message }, { status: 500 });
  }
}
