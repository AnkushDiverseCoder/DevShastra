import { pino } from "pino";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../src/app.js";
import { memoryNotes } from "./memory.js";

const setup = () => {
  const notes = memoryNotes();
  return { notes, app: createApp({ notes, logger: pino({ level: "silent" }) }) };
};

describe("notes API", () => {
  it("creates a note with 201, Location and a request id", async () => {
    const { app } = setup();
    const res = await request(app).post("/api/notes").send({ title: "  Hello  " });
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe("/api/notes/1");
    expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.title).toBe("Hello");
  });

  it("pages newest first with a cursor", async () => {
    const { app } = setup();
    for (let i = 1; i <= 3; i++) await request(app).post("/api/notes").send({ title: `N${i}` });
    const first = await request(app).get("/api/notes?limit=2");
    expect(first.body.items.map((n: { title: string }) => n.title)).toEqual(["N3", "N2"]);
    const last = await request(app).get(`/api/notes?limit=2&cursor=${first.body.nextCursor}`);
    expect(last.body).toMatchObject({ nextCursor: null });
    expect(last.body.items).toHaveLength(1);
  });

  it("returns problem+json with field messages for bad input", async () => {
    const { app } = setup();
    const res = await request(app).post("/api/notes").send({ title: "" });
    expect(res.status).toBe(400);
    expect(res.headers["content-type"]).toContain("application/problem+json");
    expect(res.body.fields).toEqual({ title: "Title is required." });
  });

  it("handles bad JSON, wrong content type, large bodies and bad queries", async () => {
    const { app } = setup();
    expect((await request(app).post("/api/notes").set("content-type", "application/json").send("{bad")).status).toBe(400);
    expect((await request(app).post("/api/notes").set("content-type", "text/plain").send("hi")).status).toBe(415);
    expect((await request(app).post("/api/notes").send({ title: "x", body: "a".repeat(70_000) })).status).toBe(413);
    expect((await request(app).get("/api/notes?limit=500")).status).toBe(400);
  });

  it("returns 404 for unknown notes and routes, 204 on delete", async () => {
    const { app } = setup();
    await request(app).post("/api/notes").send({ title: "x" });
    expect((await request(app).get("/api/notes/99")).status).toBe(404);
    expect((await request(app).get("/api/notes/abc")).status).toBe(404);
    expect((await request(app).get("/nope")).status).toBe(404);
    expect((await request(app).delete("/api/notes/1")).status).toBe(204);
    expect((await request(app).delete("/api/notes/1")).status).toBe(404);
  });

  it("hides unexpected errors behind a generic 500", async () => {
    const { app, notes } = setup();
    notes.failNext = true;
    const res = await request(app).get("/api/notes");
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("secret");
  });

  it("sets security headers and no x-powered-by", async () => {
    const { app } = setup();
    const res = await request(app).get("/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});
