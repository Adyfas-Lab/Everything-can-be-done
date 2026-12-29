import { afterEach, expect, it, vi } from "vitest";
import { streamAgentSse } from "@/lib/sse";

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each(["approval", "question"])(
  "keeps a pending %s actionable despite late progress until a new stream starts",
  async (kind) => {
    const frame = (event: string, data: unknown) =>
      `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    const working = frame("phase", { state: "working", heartbeat: true });
    const paused =
      frame("decision_required", { kind, decision_id: "d1" }) +
      frame("phase", { state: "done" }) +
      working +
      frame("run_completed", { status: "interrupted" }) +
      working.trim();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(paused))
      .mockResolvedValueOnce(new Response(frame("phase", { state: "thinking" })));
    vi.stubGlobal("fetch", fetchMock);
    const events: string[] = [];
    await streamAgentSse({ workspaceId: "ws", message: "Tes" }, (ev) =>
      events.push(ev.event),
    );
    expect(events).toEqual(["decision_required", "run_completed"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const resume = kind === "approval"
      ? { kind, decision_id: "d1", decision: "tolak" }
      : { kind: "decision", decision_id: "d1", answer: "Tetap" };
    await streamAgentSse({ threadId: "thread", resume }, (ev) =>
      events.push(ev.event),
    );
    expect(events.at(-1)).toBe("phase");
  },
);
