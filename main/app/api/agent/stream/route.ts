import { z } from "zod";
import {
  hasLlmCredentials,
  invokeAgent,
  resumeAgent,
  type AgentSseEvent,
} from "@/lib/agent";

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

function encodeSseFrame(ev: AgentSseEvent): Uint8Array {
  const payload = `event: ${ev.event}\ndata: ${JSON.stringify(ev.data)}\n\n`;
  return new TextEncoder().encode(payload);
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

  const payload = parsed.data;
  const runId = `run_${crypto.randomUUID().slice(0, 8)}`;
  const threadId =
    "message" in payload
      ? (payload.threadId ?? crypto.randomUUID())
      : payload.threadId;
  const mode = hasLlmCredentials() ? "llm" : "mock";

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (ev: AgentSseEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encodeSseFrame(ev));
        } catch {
          closed = true;
        }
      };

      const closeStream = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // Stream already closed by client abort.
        }
      };

      send({
        event: "run_started",
        data: { run_id: runId, thread_id: threadId, mode },
      });

      try {
        const result =
          "message" in payload
            ? await invokeAgent({
                threadId,
                workspaceId: payload.workspaceId ?? "default",
                message: payload.message,
                onEvent: send,
              })
            : await resumeAgent({
                threadId,
                resume: payload.resume,
                onEvent: send,
              });

        if (result.reply) {
          send({
            event: "message_delta",
            data: { teks: result.reply },
          });
        }

        if (result.interrupted) {
          for (const rawItem of result.interrupts) {
            const item =
              typeof rawItem === "object" && rawItem !== null
                ? (rawItem as Record<string, unknown>)
                : { value: rawItem };
            const isApproval = item.type === "approval";
            send({
              event: isApproval ? "approval_required" : "input_required",
              data: item,
            });
          }
        }

        send({
          event: "run_completed",
          data: {
            run_id: runId,
            status: result.interrupted ? "interrupted" : "completed",
            mode: result.mode,
            thread_id: result.threadId,
            active_template_id: result.activeTemplateId,
            traces: result.traces,
          },
        });
      } catch (err) {
        const pesan =
          err instanceof Error ? err.message : "Terjadi kesalahan pada agen.";
        send({
          event: "error",
          data: { kode: "AGENT_RUN_ERROR", pesan },
        });
      } finally {
        closeStream();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
