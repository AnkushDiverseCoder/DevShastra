import pg from "pg";

export type Db = { query: <T extends pg.QueryResultRow>(text: string, params?: unknown[]) => Promise<pg.QueryResult<T>> };

export function createPool(url: string, size: number) {
  const pool = new pg.Pool({
    connectionString: url,
    max: size,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    statement_timeout: 10_000, // a slow query fails instead of piling up connections
  });
  return pool;
}
