import "server-only";
import { getSqlClient } from "@/lib/db/client";
import { getCheckpointer } from "@/lib/agent/checkpointer";
import { clearThreadQueryCache } from "@/lib/agent/snapshot";
import { createAdminClient } from "@/lib/supabase/admin";
import { BUSINESS_FILES_BUCKET } from "./fileStorage";

type Operation = "data" | "account";
export type CleanupPreview = {
  impact: Record<string, number>;
  revision: string;
  busy: boolean;
  email: string;
  pending?: Operation;
  bulk?: boolean;
  stage?: string;
};

export async function cleanupPreview(id: string): Promise<CleanupPreview> {
  const sql = getSqlClient();
  const [job] =
    await sql`select j.id,j.reset_id,j.stage,j.impact,j.operation,p.email
    from user_cleanup j join profiles p on p.id=j.target_id where j.target_id=${id}`;
  if (job)
    return {
      impact: job.impact,
      revision: job.id,
      pending: job.operation,
      bulk: !!job.reset_id,
      stage: job.stage,
      email: job.email,
      busy: false,
    };
  const [row] = await sql`select cleanup_preview(${id}) as preview`;
  return row.preview;
}

export async function runCleanup(
  input: {
    id: string;
    operation: Operation;
    revision: string;
    phrase: string;
    reason: string;
  },
  adminId: string,
) {
  const sql = getSqlClient();
  const auth = createAdminClient();
  const { id, operation, revision, phrase, reason } = input;
  const preview = await cleanupPreview(id);
  if (
    preview.bulk ||
    preview.busy ||
    preview.revision !== revision ||
    (preview.pending && preview.pending !== operation) ||
    phrase !== (operation === "account" ? preview.email : "HAPUS DATA")
  )
    throw new Error("Stale preview");
  // Verify the service client and SQL connection refer to the same identity.
  const { data, error } = await auth.auth.admin.getUserById(id);
  if (
    error ||
    data.user.id !== id ||
    data.user.email?.toLowerCase() !== preview.email.toLowerCase() ||
    data.user.app_metadata?.athena_owner
  )
    throw new Error("Identity mismatch");
  const jobId = preview.pending
    ? revision
    : await sql.begin(async (tx) => {
        await tx`set transaction isolation level serializable`;
        const [job] =
          await tx`select begin_user_cleanup(${id},${adminId},${operation},${reason},${revision},${phrase}) as id`;
        return String(job.id);
      });
  await finishCleanup(id, adminId, operation, jobId, preview.email);
}

async function finishCleanup(
  id: string,
  adminId: string,
  operation: Operation,
  jobId: string,
  email: string,
) {
  const sql = getSqlClient();
  const auth = createAdminClient();
  // Only advance a stage after the external operation succeeds. Repeating a
  // checkpoint or object deletion after a lost response is safe.
  try {
    for (;;) {
      const stage = await sql.begin(async (tx) => {
        const [job] = await tx`select j.stage,j.workspace_id from user_cleanup j
          join profiles p on p.id=j.target_id join auth.users a on a.id=p.id
          where j.id=${jobId} and j.target_id=${id} and j.admin_id=${adminId}
          and j.operation=${operation} and p.role='user' and p.email=${email}
          and lower(a.email)=lower(p.email) and (a.raw_app_meta_data->>'athena_owner') is distinct from 'true'
          and not exists(select 1 from admin_owner where user_id=p.id) for update of j nowait`;
        if (!job) throw new Error("Invalid job");
        if (job.stage === "auth") return "auth";
        const memory = job.stage === "memory";
        if (!memory && job.stage !== "storage")
          throw new Error("Invalid stage");
        const kind = memory ? "memory" : "file";
        const rows =
          await tx`select target from chat_cleanup where user_id=${id} and kind=${kind} order by target limit ${memory ? 1 : 50}`;
        const targets = rows.map((r) => String(r.target));
        if (targets.length) {
          if (memory) {
            clearThreadQueryCache(targets[0]);
            await getCheckpointer().deleteThread(targets[0]);
          } else {
            if (
              !job.workspace_id ||
              targets.some(
                (path) =>
                  !path.startsWith(job.workspace_id + "/") ||
                  path.split("/").some((part) => part === ".." || part === "."),
              )
            )
              throw new Error("Invalid file path");
            const { error } = await auth.storage
              .from(BUSINESS_FILES_BUCKET)
              .remove(targets);
            if (error) throw error;
          }
          await tx`delete from chat_cleanup where user_id=${id} and kind=${kind} and target in ${tx(targets)}`;
          return "next";
        }
        if (memory) {
          await tx`update user_cleanup set stage='storage',updated_at=now() where id=${jobId}`;
          return "next";
        }
        if (job.workspace_id) {
          const remaining =
            await tx`insert into chat_cleanup select ${id},'file',name from storage.objects
            where bucket_id=${BUSINESS_FILES_BUCKET} and name like ${job.workspace_id + "/%"} on conflict do nothing returning 1`;
          if (remaining.length) return "retry";
        }
        if (operation === "data") {
          await tx`update user_cleanup set target_id=null where id=${jobId}`;
          return "done";
        }
        await tx`update user_cleanup set stage='auth',updated_at=now() where id=${jobId}`;
        return "auth";
      });
      if (stage === "done") return;
      if (stage === "retry") throw new Error("Storage changed");
      if (stage === "auth") {
        const { error } = await auth.auth.admin.deleteUser(id, false);
        if (error) throw error;
        const [finished] =
          await sql`select 1 from user_cleanup where id=${jobId} and stage='done' and target_id is null`;
        if (!finished) throw new Error("Auth deletion incomplete");
        return;
      }
    }
  } catch (error) {
    await sql`update user_cleanup set failures=failures+1,updated_at=now() where id=${jobId} and target_id=${id}`;
    throw error;
  }
}

export type ResetPreview = {
  revision: string;
  impact: Record<string, number>;
  busy?: boolean;
  resume?: boolean;
  remaining?: number;
  reason?: "maintenance" | "privacy";
};

export async function resetPreview(): Promise<ResetPreview> {
  const sql = getSqlClient();
  const [row] = await sql`select reset_preview() as preview`;
  return row.preview;
}

export async function runDatabaseReset(
  input: { revision: string; phrase: string; reason: string },
  adminId: string,
) {
  const sql = getSqlClient();
  const { data, error } =
    await createAdminClient().auth.admin.getUserById(adminId);
  if (
    error ||
    data.user.id !== adminId ||
    data.user.app_metadata?.athena_owner !== true
  )
    throw new Error("Invalid owner");
  const batch = await sql.begin(async (tx) => {
    await tx`set transaction isolation level serializable`;
    const [row] =
      await tx`select begin_database_reset(${adminId},${input.reason},${input.revision},${input.phrase}) as id`;
    return String(row.id);
  });
  const jobs =
    await sql`select j.id,j.target_id,p.email from user_cleanup j join profiles p on p.id=j.target_id
 where j.reset_id=${batch} and j.admin_id=${adminId} and j.operation='data' order by j.id`;
  for (const job of jobs) {
    await finishCleanup(job.target_id, adminId, "data", job.id, job.email);
  }
  const completed =
    await sql`update database_resets set finished_at=now() where id=${batch} and admin_id=${adminId} and finished_at is null
 and not exists(select 1 from user_cleanup where reset_id=${batch} and target_id is not null) returning id`;
  if (!completed.length) throw new Error("Incomplete reset");
}
