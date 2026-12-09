import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPool } from "../src/db.js";
import { pgNotesRepository } from "../src/notes/repository.js";

/** Runs against a real PostgreSQL with migrations applied (CI does this). Skipped without DATABASE_URL. */
const url = process.env.DATABASE_URL;

describe.skipIf(!url)("pgNotesRepository (database)", () => {
  const pool = createPool(url ?? "", 2);
  const repo = pgNotesRepository(pool);

  beforeAll(async () => {
    await pool.query("truncate note restart identity");
  });
  afterAll(async () => {
    await pool.query("truncate note restart identity");
    await pool.end();
  });

  it("creates, pages, reads and deletes", async () => {
    for (let i = 1; i <= 5; i++) await repo.create({ title: `Note ${i}`, body: "" });
    const first = await repo.list({ limit: 2 });
    expect(first.items.map((n) => n.title)).toEqual(["Note 5", "Note 4"]);
    const second = await repo.list({ cursor: first.nextCursor!, limit: 2 });
    expect(second.items.map((n) => n.title)).toEqual(["Note 3", "Note 2"]);
    const last = await repo.list({ cursor: second.nextCursor!, limit: 2 });
    expect(last.nextCursor).toBeNull();
    expect(await repo.get(1)).toMatchObject({ title: "Note 1" });
    expect(await repo.delete(1)).toBe(true);
    expect(await repo.get(1)).toBeNull();
  });
});
