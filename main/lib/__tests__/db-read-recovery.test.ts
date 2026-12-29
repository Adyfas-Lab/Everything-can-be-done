import { expect, it, vi } from "vitest";
import { apiErrorToResponse, isDbConnectionError } from "@/lib/api-error";
import { retryDbRead } from "@/lib/db/retry-read";

function lostConnection() {
  const cause = Object.assign(new Error("write failed"), {
    code: "CONNECTION_DESTROYED",
    cause: Object.assign(new Error("canceled"), { code: "CANCEL_UNANSWERED" }),
  });
  return new Error("private SQL and account identifier", { cause });
}

it("recovers one interrupted read without provisioning a new account", async () => {
  const read = vi
    .fn()
    .mockRejectedValueOnce(lostConnection())
    .mockResolvedValue("existing");
  expect(await retryDbRead(read)).toBe("existing");
  expect(read).toHaveBeenCalledTimes(2);
});

it("stops after one retry and keeps query details private", async () => {
  const error = lostConnection();
  const read = vi.fn().mockRejectedValue(error);
  await expect(retryDbRead(read)).rejects.toBe(error);
  expect(read).toHaveBeenCalledTimes(2);
  const res = apiErrorToResponse(error);
  expect(res.status).toBe(503);
  expect(await res.text()).not.toContain("private SQL");
});

it("does not retry incompatible schemas or authorization failures", async () => {
  for (const code of ["42703", "42501", "42P01"]) {
    const read = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error(), { code }));
    await expect(retryDbRead(read)).rejects.toMatchObject({ code });
    expect(read).toHaveBeenCalledTimes(1);
  }
  for (const code of ["CANCEL_UNANSWERED", "QUEUE_TIMEOUT", "QUERY_TIMEOUT"]) {
    expect(isDbConnectionError(Object.assign(new Error(), { code }))).toBe(
      true,
    );
  }
});

it.runIf(process.env.ATHENA_LOCAL_DB_TEST === "1")(
  "loads accounts and frames on both sides of migration 0011",
  async () => {
    expect(new URL(process.env.DATABASE_URL!).host).toBe("127.0.0.1:55422");
    const { getDb, getSqlClient } = await import("@/lib/db/client");
    const { readAccountContext, provisionAccount } = await import(
      "@/lib/db/services/account"
    );
    const { loadWorkspaceData } = await import(
      "@/lib/db/repositories/workspaces"
    );
    const { loadRunSnapshot } = await import("@/lib/agent/snapshot");
    const { sql } = await import("drizzle-orm");
    const userId = crypto.randomUUID();
    const threadId = crypto.randomUUID();
    const q = getSqlClient();
    await q`insert into auth.users (id) values (${userId})`;
    const account = await provisionAccount({
      userId,
      email: userId + "@example.test",
    });
    const { workspaceId } = account;
    expect(await readAccountContext(userId)).toEqual(account);
    await q`insert into threads (id, workspace_id) values (${threadId}, ${workspaceId})`;
    await q`insert into canvases (workspace_id, thread_id) values (${workspaceId}, ${threadId})`;
    const current = await loadWorkspaceData(getDb(), workspaceId, { threadId });
    expect(current.canvases[0].x).toBe(0);
    const rollback = new Error("rollback temporary schema");
    await expect(
      getDb().transaction(async (tx) => {
        // Temporary shadow table exercises old schema without altering shared fixtures.
        await tx.execute(
          sql`create temporary table canvases on commit drop as select id,workspace_id,thread_id,name,description,position,created_by,created_at,updated_at from public.canvases`,
        );
        const ws = await loadWorkspaceData(tx, workspaceId, {
          inTransaction: true,
          threadId,
        });
        expect(ws.canvases.length).toBeGreaterThan(0);
        expect(ws.canvases[0].x).toBeUndefined();
        expect(
          (await loadRunSnapshot(tx, workspaceId, threadId)).canvases.size,
        ).toBe(ws.canvases.length);
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  },
);
