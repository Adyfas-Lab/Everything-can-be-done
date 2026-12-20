import { config as loadEnv } from "dotenv";
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { createSetupCheckpointerPool } from "@/lib/agent/checkpointer";

loadEnv({ path: ".env.local" });
loadEnv();

async function main() {
  const connectionString =
    process.env.DIRECT_URL?.trim() ||
    process.env.CHECKPOINTER_DATABASE_URL?.trim() ||
    process.env.DATABASE_URL?.trim();

  if (!connectionString) {
    throw new Error(
      "DIRECT_URL, CHECKPOINTER_DATABASE_URL, atau DATABASE_URL wajib diset.",
    );
  }

  const pool = createSetupCheckpointerPool(connectionString);
  try {
    const saver = new PostgresSaver(pool);
    await saver.setup();

    // Lock down LangGraph tables if PostgresSaver created them in the public schema.
    await pool.query(`
      do $$
      declare
        t text;
        cp_tables text[] := array[
          'checkpoints',
          'checkpoint_blobs',
          'checkpoint_writes',
          'checkpoint_migrations'
        ];
      begin
        foreach t in array cp_tables loop
          if exists (
            select 1 from pg_tables
            where schemaname = 'public' and tablename = t
          ) then
            execute format('alter table public.%I enable row level security', t);
            execute format('revoke all on table public.%I from anon, authenticated', t);
          end if;
        end loop;
      end;
      $$;
    `);

    console.log("PostgresSaver setup dan pengamanan RLS selesai.");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
