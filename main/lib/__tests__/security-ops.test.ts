import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { computeAnalysisDatasets, seedDemoWorkspace } from "@/lib/analysis";

describe("operational security and schema migration invariants", () => {
  it("documents every env variable from lib/env.ts in .env.example", () => {
    const envExample = readFileSync(
      path.join(process.cwd(), ".env.example"),
      "utf8",
    );
    const requiredKeys = [
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      "DATABASE_URL",
      "DIRECT_URL",
      "CHECKPOINTER_DATABASE_URL",
      "SUPABASE_SERVICE_ROLE_KEY",
      "DEEPSEEK_API_KEY",
      "DEEPSEEK_MODEL",
      "DEEPSEEK_BASE_URL",
    ];
    for (const key of requiredKeys) {
      expect(envExample).toContain(`${key}=`);
    }
  });

  it("ignores .env* files while keeping .env.example tracked", () => {
    const gitignore = readFileSync(
      path.join(process.cwd(), ".gitignore"),
      "utf8",
    );
    expect(gitignore).toMatch(/\.env\*/);
    expect(gitignore).toMatch(/!\.env\.example/);
  });

  it("ships baseline migrations plus multi-frame canvas migration and RLS policies", () => {
    const ddl = readFileSync(
      path.join(process.cwd(), "drizzle/0000_hot_lethal_legion.sql"),
      "utf8",
    );
    const triggers = readFileSync(
      path.join(process.cwd(), "drizzle/0001_append_only_triggers.sql"),
      "utf8",
    );
    const rls = readFileSync(
      path.join(process.cwd(), "drizzle/0002_rls_policies.sql"),
      "utf8",
    );
    const m0003 = readFileSync(
      path.join(process.cwd(), "drizzle/0003_canvas_multiframe.sql"),
      "utf8",
    );
    const m0004 = readFileSync(
      path.join(process.cwd(), "drizzle/0004_canvas_rls.sql"),
      "utf8",
    );
    const m0005 = readFileSync(
      path.join(process.cwd(), "drizzle/0005_generic_agent_mechanism.sql"),
      "utf8",
    );
    const m0006 = readFileSync(
      path.join(process.cwd(), "drizzle/0006_generic_agent_rls.sql"),
      "utf8",
    );

    const tableMatches = ddl.match(/^CREATE TABLE "/gm) ?? [];
    expect(tableMatches).toHaveLength(22);

    expect(ddl).toContain("agent_runs_one_running_per_thread");
    expect(ddl).toContain("datasets_one_active_per_kind");
    expect(ddl).toContain("pending_actions_one_open_per_target");

    expect(triggers).toContain("prevent_row_mutation");
    expect(triggers).toContain("audit_logs_no_update_delete");
    expect(triggers).toContain("approval_decisions_no_update_delete");
    expect(triggers).toContain("limit_audit_log_no_update_delete");

    expect(rls).toContain("is_workspace_owner");
    const rlsEnableMatches = rls.match(/enable row level security/gi) ?? [];
    expect(rlsEnableMatches).toHaveLength(22);

    for (const table of [
      "profiles",
      "user_limits",
      "usage_daily",
      "limit_audit_log",
    ]) {
      expect(rls).not.toMatch(
        new RegExp(`for\\s+(insert|update|delete)\\s+.*on\\s+${table}\\b`, "i"),
      );
    }

    expect(m0003).toContain('CREATE TABLE "canvas_components"');
    expect(m0003).toContain('CREATE TABLE "canvas_links"');
    expect(m0003).toContain('INSERT INTO "canvas_components"');
    expect(m0003).toContain('DROP TABLE "canvas_widgets"');
    expect(m0003).toContain('DROP COLUMN "template_id"');

    expect(m0004).toContain("alter table canvas_components enable row level security");
    expect(m0004).toContain("alter table canvas_links enable row level security");
    expect(m0004.match(/create policy /gi) ?? []).toHaveLength(8);

    expect(m0005).toContain('CREATE TABLE "dataset_rows"');
    expect(m0005).toContain('CREATE TABLE "recipes"');
    expect(m0005).toContain('CREATE TABLE "messages"');
    expect(m0005).toContain('CREATE TABLE "canvas_revisions"');
    expect(m0005).toContain("datasets_kind_check");
    expect(m0005).toContain("'raw', 'derived'");
    expect(m0005).toContain("'partial'");

    expect(m0006).toContain("alter table dataset_rows enable row level security");
    expect(m0006).toContain("alter table recipes enable row level security");
    expect(m0006).toContain("alter table messages enable row level security");
    expect(m0006).toContain("alter table canvas_revisions enable row level security");
    expect(m0006.match(/create policy /gi) ?? []).toHaveLength(16);
  });

  it("contains zero unsafe dynamic code execution in lib/ai-ui, lib/agent, and lib/data", () => {
    for (const dir of ["lib/ai-ui", "lib/agent", "lib/data"]) {
      const fullDir = path.join(process.cwd(), dir);
      for (const file of readdirSync(fullDir)) {
        if (!file.endsWith(".ts")) continue;
        const src = readFileSync(path.join(fullDir, file), "utf8");
        expect(src).not.toMatch(/\beval\s*\(/);
        expect(src).not.toContain("new Function");
        expect(src).not.toContain("dangerouslySetInnerHTML");
      }
    }
  });

  it("preserves golden deterministic engine totals for demo seed", () => {
    const ws = seedDemoWorkspace(`golden_${Date.now()}`);
    computeAnalysisDatasets(ws, 15);

    expect(ws.datasets.estimasi?.total.omzet).toBe(400000);
    expect(ws.datasets.estimasi?.total.labaEstimasi).toBe(141000);
    expect(ws.datasets.rekonsiliasi?.total.selisihTotal).toBe(-6000);
    expect(ws.datasets.rekonsiliasi?.total.labaPasti).toBe(98800);
    expect(ws.datasets.rekonsiliasi?.tarifEfektifPersen).toBe(10);
  });
});
