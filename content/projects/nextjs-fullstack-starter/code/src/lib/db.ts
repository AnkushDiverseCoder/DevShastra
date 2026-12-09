import "server-only";

import { Pool, type QueryResultRow } from "pg";

import { env } from "./env";

/**
 * One connection pool per server process. In development, Next.js reloads modules on every change,
 * so the pool is kept on globalThis instead of opening a new pool each time.
 */
const globalForPool = globalThis as unknown as { pgPool?: Pool };

function pool() {
  if (!globalForPool.pgPool) {
    const { DATABASE_URL, DATABASE_POOL_SIZE } = env();
    globalForPool.pgPool = new Pool({
      connectionString: DATABASE_URL,
      max: DATABASE_POOL_SIZE,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 30_000,
      statement_timeout: 10_000, // a slow query fails instead of piling up connections
    });
    globalForPool.pgPool.on("error", (e) => console.error(JSON.stringify({ level: "error", msg: "idle pg client error", error: e.message })));
  }
  return globalForPool.pgPool;
}

export async function query<T extends QueryResultRow>(text: string, params: unknown[] = []) {
  return pool().query<T>(text, params);
}
