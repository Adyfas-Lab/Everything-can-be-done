import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { Pool } from "pg";
import { getDatabaseUrl, getServerEnv } from "@/lib/env";

const globalForCheckpointer = globalThis as typeof globalThis & {
  __athenaCheckpointerPool?: Pool;
  __athenaPostgresSaver?: PostgresSaver;
};

export function createSetupCheckpointerPool(connectionString: string): Pool {
  return new Pool({
    connectionString,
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
      connectionString,
      max: 5,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
      statement_timeout: 15_000,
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
