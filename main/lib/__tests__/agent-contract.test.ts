import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildPgPoolConfig } from "@/lib/agent/checkpointer";
import {
  ResumePayloadSchema,
  normalizeResumePayload,
} from "@/lib/agent/resume";
import {
  AGENT_TOOLS,
  TOOL_ALLOWLIST,
  periksaTool,
  tambahKomponenTool,
  ubahKomponenTool,
} from "@/lib/agent/tools";

const EXPECTED_TOOLS = [
  "perbarui_rencana",
  "tanya_pengguna",
  "baca_file",
  "petakan_kolom",
  "simpan_hpp",
  "muat_data_demo",
  "hitung_estimasi_laba",
  "cocokkan_income",
  "jalankan_analisis",
  "verifikasi_hasil",
  "usulkan_tindakan",
  "terapkan_perubahan",
  "daftar_komponen",
  "buat_kanvas",
  "daftar_kanvas",
  "tambah_komponen",
  "ubah_komponen",
  "hapus_komponen",
  "pindah_komponen",
  "hubungkan_kanvas",
  "putus_hubungan",
];

describe("agent tools and resume contract", () => {
  it("registers the exact 21 final tools without removed legacy tools", () => {
    expect(AGENT_TOOLS).toHaveLength(21);
    expect([...TOOL_ALLOWLIST].sort()).toEqual([...EXPECTED_TOOLS].sort());
    expect(TOOL_ALLOWLIST.has("analisis_bisnis")).toBe(false);
    expect(TOOL_ALLOWLIST.has("ubah_widget")).toBe(false);
  });

  it("forbids input_value inside tambah_komponen and ubah_komponen tool schemas", () => {
    const addShape = (tambahKomponenTool.schema as unknown as { shape?: Record<string, unknown> }).shape ?? {};
    const editShape = (ubahKomponenTool.schema as unknown as { shape?: Record<string, unknown> }).shape ?? {};
    expect("input_value" in addShape).toBe(false);
    expect("input_value" in editShape).toBe(false);
  });

  it("enforces workspace ownership and analysis prerequisites in periksaTool", () => {
    const ctx = {
      workspaceId: "ws1",
      hppKosong: ["Topi"],
      adaEstimasi: false,
      fileIds: new Set(["f1"]),
      actionStatuses: new Map([["a1", "diusulkan"]]),
      canvasIds: new Set(["c1"]),
      componentIds: new Set(["k1", "k2"]),
      linkIds: new Set(["l1"]),
    };

    expect(periksaTool("tambah_komponen", { canvas_id: "c1" }, ctx)).toBeNull();
    expect(periksaTool("tambah_komponen", { canvas_id: "other" }, ctx)).toContain("Ditolak");
    expect(periksaTool("ubah_komponen", { komponen_id: "other" }, ctx)).toContain("Ditolak");
    expect(periksaTool("hapus_komponen", { komponen_id: "k1" }, ctx)).toBeNull();
    expect(periksaTool("hubungkan_kanvas", { sumber_komponen_id: "k1", target_komponen_id: "k2" }, ctx)).toBeNull();
    expect(periksaTool("hubungkan_kanvas", { sumber_komponen_id: "k1", target_komponen_id: "x" }, ctx)).toContain("Ditolak");
    expect(periksaTool("putus_hubungan", { link_id: "other" }, ctx)).toContain("Ditolak");
    expect(periksaTool("jalankan_analisis", { jenis: "estimasi_laba" }, ctx)).toContain("HPP");
    expect(periksaTool("jalankan_analisis", { jenis: "rekonsiliasi_income" }, ctx)).toContain("estimasi");
    expect(periksaTool("analisis_bisnis", {}, ctx)).toContain("tidak dikenal");
  });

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

  it("configures pg Pool SSL safely for Supabase pooler and local URLs", () => {
    const supa = buildPgPoolConfig(
      "postgresql://postgres.ref:pwd@aws-1-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=require",
    );
    expect(supa.connectionString).not.toContain("sslmode=");
    expect(supa.ssl).toEqual({ rejectUnauthorized: false });

    const verified = buildPgPoolConfig(
      "postgresql://postgres:pwd@example.com:5432/postgres?sslmode=verify-full",
    );
    expect(verified.connectionString).not.toContain("sslmode=");
    expect(verified.ssl).toEqual({ rejectUnauthorized: true });

    const disabled = buildPgPoolConfig(
      "postgresql://postgres:pwd@example.com:5432/postgres?sslmode=disable",
    );
    expect(disabled.ssl).toBeUndefined();

    const local = buildPgPoolConfig(
      "postgresql://postgres:pwd@localhost:5432/postgres",
    );
    expect(local.ssl).toBeUndefined();
  });
});
