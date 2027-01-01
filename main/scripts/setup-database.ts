import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { parse } from "dotenv";
import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";
import { readMigrationFiles } from "drizzle-orm/migrator";

let stage = "Periksa PROJECT_REF dan DIRECT_URL di .env.setup";
async function setup() {
  const {
    PROJECT_REF: ref,
    DIRECT_URL: url,
    SUPABASE_SERVICE_ROLE_KEY: key,
  } = parse(readFileSync(".env.setup"));
  if (!ref || !/^[a-z0-9]{20}$/.test(ref) || !url) throw Error();
  const target = new URL(url);
  const direct =
    target.hostname === `db.${ref}.supabase.co` &&
    target.username === "postgres";
  const session =
    target.hostname.endsWith(".pooler.supabase.com") &&
    target.username === `postgres.${ref}`;
  if (
    (!direct && !session) ||
    !["postgres:", "postgresql:"].includes(target.protocol) ||
    !target.password ||
    !["", "5432"].includes(target.port) ||
    target.pathname !== "/postgres" ||
    [...target.searchParams.keys()].some((k) => k !== "sslmode")
  )
    throw Error();
  stage = "Target harus berbeda dari proyek aplikasi aktif";
  for (const file of [".env", ".env.local"]) {
    if (existsSync(file) && readFileSync(file, "utf8").includes(ref))
      throw Error();
  }
  console.log("Target Supabase", ref);
  const db = postgres(url, { prepare: false, max: 1, connect_timeout: 15 });
  try {
    stage = "Periksa koneksi, skema Supabase dan riwayat migrasi";
    const migrations = readMigrationFiles({ migrationsFolder: "drizzle" });
    const [state] = await db`select to_regclass('auth.users') as users,
      to_regclass('drizzle.__drizzle_migrations') as journal,
      exists(select from pg_tables where schemaname='public') as populated`;
    if (!state.users || (state.populated && !state.journal)) throw Error();
    const history = () =>
      db`select hash,created_at from drizzle.__drizzle_migrations order by id`;
    const matches = (row: postgres.Row, i: number) =>
      row.hash === migrations[i]?.hash &&
      Number(row.created_at) === migrations[i]?.folderMillis;
    if (state.journal) {
      const rows = await history();
      if ((!rows.length && state.populated) || !rows.every(matches))
        throw Error();
    }
    for (const task of ["db:check", "db:migrate", "db:setup-checkpointer"]) {
      stage = task;
      console.log(task);
      const result = spawnSync("npm", ["run", task], {
        env: {
          ...process.env,
          DIRECT_URL: url,
          DATABASE_URL: url,
          CHECKPOINTER_DATABASE_URL: url,
        },
        stdio: "pipe",
      });
      if (result.status !== 0) throw Error();
    }
    stage = "Verifikasi migrasi, RLS dan trigger";
    const rows = await history();
    if (rows.length !== migrations.length || !rows.every(matches))
      throw Error();
    const createdTables = migrations.flatMap((m) =>
      m.sql.flatMap((s) =>
        Array.from(
          s.matchAll(
            /create table\s+(?:if not exists\s+)?(?:"public"\.)?"?(\w+)/gi,
          ),
          (x) => x[1],
        ),
      ),
    );
    // Migration 0003 replaces the original canvas_widgets table.
    const tables = createdTables.filter((name) => name !== "canvas_widgets");
    tables.push(
      "checkpoints",
      "checkpoint_blobs",
      "checkpoint_writes",
      "checkpoint_migrations",
    );
    const secured =
      await db`select relname from pg_class where relnamespace='public'::regnamespace
      and relkind='r' and relrowsecurity and relname in ${db(tables)}`;
    if (secured.length !== tables.length) throw Error();
    const [checks] =
      await db`select exists(select from pg_trigger where tgrelid='public.agent_runs'::regclass
      and tgname='retain_usage' and tgenabled <> 'D') as retained,
      exists(select from information_schema.role_table_grants where table_schema='public'
        and table_name='stt_settings' and grantee in ('anon','authenticated','PUBLIC')) as exposed`;
    if (!checks.retained || checks.exposed) throw Error();
    await db`select offset_x,offset_y from public.canvases limit 0`;
    console.log("Tabel terverifikasi", tables.length);
    stage = "Storage business-files";
    const name = "business-files";
    if (key) {
      const { storage } = createClient(`https://${ref}.supabase.co`, key, {
        auth: { persistSession: false },
      });
      const { data, error } = await storage.listBuckets();
      if (error) throw Error();
      if (
        !data.some((b) => b.id === name) &&
        (await storage.createBucket(name, { public: false })).error
      )
        throw Error();
    }
    const [bucket] =
      await db`select public from storage.buckets where id=${name}`;
    if (bucket?.public !== false) {
      stage =
        "Buat bucket privat business-files di Dashboard lalu ulangi db:setup";
      throw Error();
    }
    console.log("Setup selesai");
  } finally {
    await db.end();
  }
}
setup().catch(() => {
  console.error("Setup terhenti.", stage);
  process.exitCode = 1;
});
