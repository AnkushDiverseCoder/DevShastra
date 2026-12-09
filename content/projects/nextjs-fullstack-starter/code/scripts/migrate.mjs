// Applies migrations/*.sql in name order, each once, each in its own transaction.
// An advisory lock makes it safe when several app instances start at the same time.
// Usage: DATABASE_URL=postgres://... node scripts/migrate.mjs
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import pg from "pg";

const LOCK_ID = 727_001; // any constant number, the same for every instance
const dir = join(import.meta.dirname, "..", "migrations");

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("select pg_advisory_lock($1)", [LOCK_ID]);
  await client.query(`create table if not exists schema_migrations (
      version text primary key,
      applied_at timestamptz not null default now())`);
  const done = new Set((await client.query("select version from schema_migrations")).rows.map((r) => r.version));
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(join(dir, file), "utf8");
    await client.query("begin");
    try {
      await client.query(sql);
      await client.query("insert into schema_migrations (version) values ($1)", [file]);
      await client.query("commit");
      console.log(`applied ${file}`);
    } catch (e) {
      await client.query("rollback");
      throw new Error(`${file} failed: ${e.message}`);
    }
  }
  console.log("migrations up to date");
} finally {
  await client.query("select pg_advisory_unlock($1)", [LOCK_ID]).catch(() => {});
  await client.end();
}
