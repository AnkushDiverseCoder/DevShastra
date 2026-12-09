import { describe, expect, it } from "vitest";

import { HttpError, readJson, route } from "@/lib/http";

const json = (body: string, type = "application/json") =>
  new Request("http://test/api", { method: "POST", body, headers: { "content-type": type } });

describe("readJson", () => {
  it("rejects other content types and bad JSON", async () => {
    await expect(readJson(json("{}", "text/plain"))).rejects.toMatchObject({ status: 415 });
    await expect(readJson(json("{bad"))).rejects.toMatchObject({ status: 400 });
  });

  it("rejects bodies over 64 KB", async () => {
    await expect(readJson(json(JSON.stringify({ x: "a".repeat(70_000) })))).rejects.toMatchObject({ status: 413 });
  });
});

describe("route", () => {
  it("turns HttpError into problem+json and adds a request id", async () => {
    const res = await route(async () => {
      throw new HttpError(404, "Nope");
    })(new Request("http://test/x"), {});
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toBe("application/problem+json");
    expect(res.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
    expect(await res.json()).toMatchObject({ status: 404, detail: "Nope" });
  });

  it("hides unexpected errors and keeps a safe incoming request id", async () => {
    const original = console.error;
    console.error = () => {};
    try {
      const res = await route(async () => {
        throw new Error("secret SQL detail");
      })(new Request("http://test/x", { headers: { "x-request-id": "abc12345" } }), {});
      expect(res.status).toBe(500);
      expect(JSON.stringify(await res.json())).not.toContain("secret");
      expect(res.headers.get("x-request-id")).toBe("abc12345");
    } finally {
      console.error = original;
    }
  });
});
