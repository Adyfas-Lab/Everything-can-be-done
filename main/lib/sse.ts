import type { AgentSseEvent } from "@/lib/agent";
import type { ChatAttachment } from "@/lib/chat-attachments";

export type AgentStreamPayload =
  | {
      threadId: string;
      workspaceId: string;
      followup: import("./db/repositories/runs").Followup;
    }
  | {
      threadId?: string;
      workspaceId: string;
      message: string;
      selection?: string[];
      attachments?: ChatAttachment[];
    }
  | {
      threadId: string;
      resume: unknown;
    };

function parseSseFrame(rawFrame: string): AgentSseEvent | null {
  const lines = rawFrame.split(/\r?\n/);
  let eventName = "";
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith("event:")) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trim());
    }
  }

  if (!eventName || dataLines.length === 0) {
    return null;
  }

  try {
    const parsedData = JSON.parse(dataLines.join("\n")) as unknown;
    return {
      event: eventName,
      data: parsedData,
    } as AgentSseEvent;
  } catch {
    return null;
  }
}

export type StreamAgentSseOptions = {
  signal?: AbortSignal;
};

export async function streamAgentSse(
  payload: AgentStreamPayload,
  onEvent: (ev: AgentSseEvent) => void,
  options?: StreamAgentSseOptions,
): Promise<void> {
  const signal = options?.signal;
  const response = await fetch("/api/agent/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new Error(errBody.error ?? "Gagal membuka stream agen.");
  }

  if (!response.body) {
    throw new Error("Stream response tidak tersedia.");
  }

  // Older servers may send progress while persisting a paused run.
  let paused = false;
  function dispatch(frame: string) {
    const event = parseSseFrame(frame);
    if (!event || (paused && event.event === "phase")) return;
    if (event.event === "decision_required") paused = true;
    onEvent(event);
  }

  const reader = response.body.getReader();
  const onAbort = () => {
    void reader.cancel().catch(() => {});
  };
  if (signal) {
    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });
  }

  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      if (signal?.aborted) break;
      const { done, value } = await reader.read();
      if (done || signal?.aborted) break;

      buffer += decoder.decode(value, { stream: true });
      let separatorIdx = buffer.indexOf("\n\n");

      while (separatorIdx !== -1) {
        const frame = buffer.slice(0, separatorIdx);
        buffer = buffer.slice(separatorIdx + 2);
        dispatch(frame);
        separatorIdx = buffer.indexOf("\n\n");
      }
    }

    if (!signal?.aborted) {
      buffer += decoder.decode();
      if (buffer.trim()) {
        dispatch(buffer);
      }
    }
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }
}
