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

export async function streamAgentSse(
  payload: AgentStreamPayload,
  onEvent: (ev: AgentSseEvent) => void,
): Promise<void> {
  const response = await fetch("/api/agent/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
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
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    let separatorIdx = buffer.indexOf("\n\n");

    while (separatorIdx !== -1) {
      const frame = buffer.slice(0, separatorIdx);
      buffer = buffer.slice(separatorIdx + 2);
      dispatch(frame);
      separatorIdx = buffer.indexOf("\n\n");
    }
  }

  buffer += decoder.decode();
  if (buffer.trim()) {
    dispatch(buffer);
  }
}
