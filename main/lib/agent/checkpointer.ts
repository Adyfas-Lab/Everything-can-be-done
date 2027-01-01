import { readFileSync } from "node:fs";
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { Pool, type PoolConfig } from "pg";
import { getDatabaseUrl, getServerEnv } from "@/lib/env";

const globalForCheckpointer = globalThis as typeof globalThis & {
  __athenaCheckpointerPool?: Pool;
  __athenaPostgresSaver?: PostgresSaver;
  __athenaCheckpointerCaWarned?: boolean;
};

function resolveCaCertificate(): string | undefined {
  const raw =
    process.env.DATABASE_CA_CERT?.trim() ||
    process.env.PGSSLROOTCERT?.trim() ||
    "";
  if (!raw) return undefined;
  if (raw.includes("BEGIN CERTIFICATE")) {
    return raw.replace(/\\n/g, "\n");
  }
  return readFileSync(raw, "utf8");
}

// Strip sslmode from URL so pg-connection-string does not promote it to verify-full
// and override the explicit ssl option required for Supabase Supavisor poolers.
export function buildPgPoolConfig(rawConnectionString: string): PoolConfig {
  const parsed = new URL(rawConnectionString);
  const sslmode = parsed.searchParams.get("sslmode")?.toLowerCase();
  parsed.searchParams.delete("sslmode");

  const ca = resolveCaCertificate();
  let ssl: PoolConfig["ssl"];
  if (sslmode === "disable") {
    ssl = false;
  } else if (ca) {
    ssl = { rejectUnauthorized: true, ca };
  } else if (sslmode === "verify-full" || sslmode === "verify-ca") {
    ssl = { rejectUnauthorized: true };
  } else if (
    !sslmode &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
  ) {
    ssl = false;
  } else {
    if (
      process.env.NODE_ENV === "production" &&
      !globalForCheckpointer.__athenaCheckpointerCaWarned
    ) {
      globalForCheckpointer.__athenaCheckpointerCaWarned = true;
      console.warn(
        "[CHECKPOINTER_TLS_WARN] DATABASE_CA_CERT/PGSSLROOTCERT is unset in production; using rejectUnauthorized=false for Supabase Supavisor compatibility.",
      );
    }
    ssl = { rejectUnauthorized: false };
  }

  return {
    connectionString: parsed.toString(),
    ...(ssl ? { ssl } : {}),
    connectionTimeoutMillis: 15_000,
    idleTimeoutMillis: 20_000,
    query_timeout: 20_000,
    max: 3,
  };
}

export function createSetupCheckpointerPool(connectionString: string): Pool {
  return new Pool({
    ...buildPgPoolConfig(connectionString),
    max: 2,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
    statement_timeout: 30_000,
  });
}

export function getCheckpointerPool(): Pool {
  if (!globalForCheckpointer.__athenaCheckpointerPool) {
    const serverEnv = getServerEnv();
    const connectionString =
      serverEnv.CHECKPOINTER_DATABASE_URL ?? getDatabaseUrl();

    globalForCheckpointer.__athenaCheckpointerPool = new Pool({
      ...buildPgPoolConfig(connectionString),
      max: 3,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
    });
  }
  return globalForCheckpointer.__athenaCheckpointerPool;
}

export function getCheckpointer(): PostgresSaver {
  if (!globalForCheckpointer.__athenaPostgresSaver) {
    globalForCheckpointer.__athenaPostgresSaver = new PostgresSaver(
      getCheckpointerPool(),
    );
  }
  return globalForCheckpointer.__athenaPostgresSaver;
}
