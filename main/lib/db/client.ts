import postgres, { type Sql } from "postgres";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { getDatabaseUrl, hasDatabaseUrl } from "@/lib/env";
import * as schema from "./schema";

type AthenaDb = PostgresJsDatabase<typeof schema>;

const globalForDb = globalThis as typeof globalThis & {
  __athenaSql?: Sql;
  __athenaDb?: AthenaDb;
};

export function getSqlClient(): Sql {
  if (!globalForDb.__athenaSql) {
    const url = getDatabaseUrl();
    // prepare: false is required when connecting through Supabase transaction pooler (port 6543).
    globalForDb.__athenaSql = postgres(url, {
      prepare: false,
      // Bound parallel sessions and avoid canceling unrelated pipelined reads
      // when the transaction pooler drops a socket.
      max: 4,
      max_pipeline: 1,
      idle_timeout: 20,
      connect_timeout: 15,
      max_lifetime: 60 * 5,
      query_timeout: 30,
      queue_timeout: 20,
      connection: { statement_timeout: 20000 },
    });
  }
  return globalForDb.__athenaSql;
}

export function getDb(): AthenaDb {
  if (!globalForDb.__athenaDb) {
    globalForDb.__athenaDb = drizzle(getSqlClient(), { schema });
  }
  return globalForDb.__athenaDb;
}

export async function checkDbHealth(): Promise<boolean> {
  if (!hasDatabaseUrl()) {
    return false;
  }
  try {
    const sql = getSqlClient();
    await sql`select 1`;
    return true;
  } catch {
    return false;
  }
}
