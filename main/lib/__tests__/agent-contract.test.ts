import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ResumePayloadSchema,
  normalizeResumePayload,
} from "@/lib/agent/resume";

describe("agent resume payload contract", () => {
  it("normalizes valid question and approval payloads", () => {
    const q = ResumePayloadSchema.parse({
      kind: "question",
      question_id: "q_hpp_topi",
      answer: 45000,
    });
    expect(
      normalizeResumePayload(q, [
        { type: "question", question_id: "q_hpp_topi" },
      ]),
    ).toBe(45000);

    const a = ResumePayloadSchema.parse({
      kind: "approval",
      action_id: "11111111-1111-4111-8111-111111111111",
      decision: "ubah",
      parameter_final: { harga_baru: 65000 },
      catatan: "Naik bertahap",
    });
    expect(normalizeResumePayload(a, [{ type: "approval" }])).toEqual({
      decision: "ubah",
      parameter_final: { harga_baru: 65000 },
      catatan: "Naik bertahap",
    });
  });

  it("rejects resume when thread has no pending interrupt or question_id mismatches", () => {
    const q = ResumePayloadSchema.parse({
      kind: "question",
      question_id: "q_1",
      answer: "ya",
    });
    expect(() => normalizeResumePayload(q, [])).toThrowError(
      /tidak sedang menunggu/i,
    );
    expect(() =>
      normalizeResumePayload(q, [{ type: "question", question_id: "q_2" }]),
    ).toThrowError(/question_id tidak cocok/i);
  });

  it("removes MemorySaver from production graph runtime", () => {
    const graphSource = readFileSync(
      path.join(process.cwd(), "lib/agent/graph.ts"),
      "utf8",
    );
    expect(graphSource).not.toContain("MemorySaver");
    expect(graphSource).not.toContain("__athenaCheckpointer");
  });
});
