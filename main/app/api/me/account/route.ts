import { checkSameOrigin, requireUser } from "@/lib/auth/server";
import { resolveAccountContext } from "@/lib/db/services/account";
import { getSqlClient } from "@/lib/db/client";
import { clearThreadQueryCache } from "@/lib/agent/snapshot";
import { getCheckpointer } from "@/lib/agent/checkpointer";
import { apiErrorToResponse, AppApiError } from "@/lib/api-error";
import { BUSINESS_FILES_BUCKET } from "@/lib/db/services/fileStorage";
import { createAdminClient } from "@/lib/supabase/admin";
import { createHash } from "node:crypto";

function revision(rows: unknown[]) {
  return createHash("sha256").update(JSON.stringify(rows)).digest("hex");
}
export async function GET() {
  try {
    const user = await requireUser(),
      { profile, workspaceId } = await resolveAccountContext(user),
      sql = getSqlClient();
    const threads =
      await sql`select id,updated_at from threads where workspace_id=${workspaceId} order by id`;
    const [schema] = await sql`select
      to_regclass('public.archived_usage') is not null as archive,
      to_regclass('public.chat_cleanup') is not null as cleanup`;
    const archive = schema.archive
      ? sql`union all select day,tokens_in,tokens_out from archived_usage where user_id=${user.id}`
      : sql``;
    const daily =
      await sql`select day::text, sum(tokens_in)::float8 as input,sum(tokens_out)::float8 as output from (
 select (started_at at time zone 'Asia/Jakarta')::date as day,tokens_in,tokens_out from agent_runs where user_id=${user.id}
 ${archive}
 ) u group by day order by day desc`;
    const chats =
      await sql`select t.title,sum(r.tokens_in::bigint+r.tokens_out)::float8 as total from threads t join agent_runs r on t.id=r.thread_id where r.user_id=${user.id} group by t.id order by total desc`;
    return Response.json(
      {
        name: user.name,
        email: user.email,
        role: profile.role,
        created: profile.createdAt,
        daily,
        chats,
        count: threads.length,
        canClear: schema.archive && schema.cleanup,
        revision: revision(threads),
      },
      { headers: { "Cache-Control": "private,no-store" } },
    );
  } catch (e) {
    return apiErrorToResponse(e);
  }
}
export async function DELETE(request: Request) {
  try {
    checkSameOrigin(request);
    const user = await requireUser(),
      { workspaceId } = await resolveAccountContext(user),
      sql = getSqlClient();
    let body: { confirm?: unknown; revision?: unknown };
    try {
      const parsed = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("not-object");
      }
      body = parsed as { confirm?: unknown; revision?: unknown };
    } catch {
      throw new AppApiError("INVALID_JSON", "Invalid JSON body.", 400);
    }
    await sql.begin(async (tx) => {
      await tx`select id from workspaces where id=${workspaceId} for update`;
      const rows =
        await tx`select id,updated_at from threads where workspace_id=${workspaceId} order by id for update`;
      if (
        body.confirm !== "HAPUS" ||
        body.revision !== revision(rows) ||
        (
          await tx`select id from agent_runs where workspace_id=${workspaceId} and status='running'`
        ).length
      )
        throw new AppApiError(
          "VALIDATION_ERROR",
          "Riwayat berubah atau analisis masih berjalan. Buka ulang pengaturan.",
          409,
        );
      await tx`insert into chat_cleanup select ${user.id},'memory',id::text from threads where workspace_id=${workspaceId} on conflict do nothing`;
      await tx`with removed as (delete from files f where workspace_id=${workspaceId} and uploaded_by=${user.id} and thread_id is not null and not exists(select 1 from datasets d where f.id=any(d.source_file_ids) and (d.thread_id is null or d.workspace_id<>f.workspace_id)) returning storage_path)
 insert into chat_cleanup select ${user.id},'file',storage_path from removed on conflict do nothing`;
      await tx`delete from pending_actions where workspace_id=${workspaceId} and thread_id is not null and status='diusulkan'`;
      await tx`delete from threads where workspace_id=${workspaceId}`;
    });
    const CLEANUP_BATCH_SIZE = 100;
    const claimed = await sql<{ kind: string; target: string }[]>`
      delete from chat_cleanup c
      where (c.user_id, c.kind, c.target) in (
        select user_id, kind, target
        from chat_cleanup
        where user_id = ${user.id}
        limit ${CLEANUP_BATCH_SIZE}
        for update skip locked
      )
      returning c.kind, c.target
    `;

    const requeue: Array<{ kind: string; target: string }> = [];
    const fileTargets: string[] = [];

    for (const row of claimed) {
      if (row.kind === "memory") {
        try {
          clearThreadQueryCache(row.target);
          await getCheckpointer().deleteThread(row.target);
        } catch (err) {
          console.warn("[ACCOUNT_CLEANUP_MEMORY_FAILED]", {
            userId: user.id,
            target: row.target,
            reason: err instanceof Error ? err.message : "unknown",
          });
          requeue.push(row);
        }
      } else if (row.target.startsWith(workspaceId + "/")) {
        fileTargets.push(row.target);
      } else {
        console.warn("[ACCOUNT_CLEANUP_INVALID_PATH]", {
          userId: user.id,
          target: row.target,
        });
      }
    }

    if (fileTargets.length > 0) {
      try {
        const storage = createAdminClient().storage.from(BUSINESS_FILES_BUCKET);
        for (let i = 0; i < fileTargets.length; i += CLEANUP_BATCH_SIZE) {
          const batch = fileTargets.slice(i, i + CLEANUP_BATCH_SIZE);
          const { error } = await storage.remove(batch);
          if (error) {
            console.warn("[ACCOUNT_CLEANUP_STORAGE_FAILED]", {
              userId: user.id,
              count: batch.length,
              reason: error.message,
            });
            for (const target of batch) {
              requeue.push({ kind: "file", target });
            }
          }
        }
      } catch (err) {
        console.warn("[ACCOUNT_CLEANUP_STORAGE_FAILED]", {
          userId: user.id,
          count: fileTargets.length,
          reason: err instanceof Error ? err.message : "unknown",
        });
        for (const target of fileTargets) {
          requeue.push({ kind: "file", target });
        }
      }
    }

    if (requeue.length > 0) {
      for (const item of requeue) {
        await sql`
          insert into chat_cleanup (user_id, kind, target)
          values (${user.id}, ${item.kind}, ${item.target})
          on conflict do nothing
        `.catch(() => {});
      }
    }
    return Response.json({ ok: true });
  } catch (e) {
    return apiErrorToResponse(e);
  }
}
