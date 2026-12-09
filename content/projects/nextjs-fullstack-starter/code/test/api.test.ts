import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Calls the real route handlers against a real PostgreSQL. Needs DATABASE_URL pointing at a
 * throwaway database with migrations applied (CI does this); skipped otherwise.
 */
const enabled = !!process.env.DATABASE_URL;

describe.skipIf(!enabled)("notes API (database)", () => {
  let notes: typeof import("@/app/api/notes/route");
  let one: typeof import("@/app/api/notes/[id]/route");
  let db: typeof import("@/lib/db");

  beforeAll(async () => {
    notes = await import("@/app/api/notes/route");
    one = await import("@/app/api/notes/[id]/route");
    db = await import("@/lib/db");
    await db.query("truncate note restart identity");
  });

  afterAll(async () => {
    await db.query("truncate note restart identity");
  });

  const post = (body: unknown) =>
    notes.POST(new Request("http://test/api/notes", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }), {});
  const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

  it("creates, pages, reads and deletes", async () => {
    for (let i = 1; i <= 3; i++) expect((await post({ title: `Note ${i}` })).status).toBe(201);

    const first = await (await notes.GET(new Request("http://test/api/notes?limit=2"), {})).json();
    expect(first.items.map((n: { title: string }) => n.title)).toEqual(["Note 3", "Note 2"]);
    const last = await (await notes.GET(new Request(`http://test/api/notes?limit=2&cursor=${first.nextCursor}`), {})).json();
    expect(last.items).toHaveLength(1);
    expect(last.nextCursor).toBeNull();

    expect((await one.GET(new Request("http://test"), ctx("1"))).status).toBe(200);
    expect((await one.DELETE(new Request("http://test"), ctx("1"))).status).toBe(204);
    expect((await one.GET(new Request("http://test"), ctx("1"))).status).toBe(404);
  });

  it("returns field errors for bad input", async () => {
    const res = await post({ title: "" });
    expect(res.status).toBe(400);
    expect((await res.json()).fields.title).toBe("Title is required.");
  });
});
