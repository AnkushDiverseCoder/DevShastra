import { describe, expect, it } from "vitest";

import { BASE, createApi, FixtureError, RequestLimit } from "../../../../public/runner/rest-mock.mjs";
import { execJs } from "./js-exec";

const users = Array.from({ length: 5 }, (_, i) => ({ id: i + 1, name: `U${i + 1}`, team: i % 2 ? "b" : "a" }));
const fixture = (extra: object = {}) =>
  JSON.stringify({ page_size: 2, collections: { users, orders: [{ id: 9, user_id: 2, total: 50 }] }, children: { "users/orders": "user_id" }, ...extra });
const body = (r: { body: string }) => JSON.parse(r.body);

describe("REST sandbox", () => {
  it("pages a collection with next links", () => {
    const api = createApi(fixture());
    const p1 = body(api.request("GET", `${BASE}/users`));
    expect(p1.data.map((u: { id: number }) => u.id)).toEqual([1, 2]);
    expect(p1.next).toBe(`${BASE}/users?page=2`);
    const p3 = body(api.request("GET", `${BASE}/users?page=3`));
    expect(p3).toEqual({ data: [users[4]], next: null });
    expect(body(api.request("GET", `${BASE}/users?page=9`))).toEqual({ data: [], next: null });
    expect(api.request("GET", `${BASE}/users?page=0`).status).toBe(400);
  });

  it("filters, keeps filters in next links, and can end on an empty page", () => {
    const api = createApi(fixture({ empty_last_page: true }));
    const p1 = body(api.request("GET", `${BASE}/users?team=a`));
    expect(p1.data.map((u: { id: number }) => u.id)).toEqual([1, 3]);
    expect(p1.next).toBe(`${BASE}/users?team=a&page=2`);
    const p2 = body(api.request("GET", p1.next));
    expect(p2.data.map((u: { id: number }) => u.id)).toEqual([5]);
    expect(body(api.request("GET", p2.next))).toEqual({ data: [], next: null });
  });

  it("serves items, nested children and 404s", () => {
    const api = createApi(fixture());
    expect(body(api.request("GET", `${BASE}/users/2`)).name).toBe("U2");
    expect(api.request("GET", `${BASE}/users/42`).status).toBe(404);
    expect(body(api.request("GET", `${BASE}/users/2/orders`)).data).toHaveLength(1);
    expect(api.request("GET", `${BASE}/users/42/orders`).status).toBe(404);
    expect(api.request("GET", `${BASE}/teams`).status).toBe(404);
    expect(api.request("POST", `${BASE}/users`).status).toBe(405);
    const hidden = createApi(fixture({ unlisted: ["orders"] }));
    expect(hidden.request("GET", `${BASE}/orders`).status).toBe(404);
    expect(hidden.request("GET", `${BASE}/orders/9`).status).toBe(200);
    expect(body(hidden.request("GET", `${BASE}/users/2/orders`)).data).toHaveLength(1);
  });

  it("returns scripted faults in turn, then the real answer", () => {
    const api = createApi(fixture({ faults: [{ path: "/users?page=1", status: [503, 429] }] }));
    expect(api.request("GET", `${BASE}/users`).status).toBe(503);
    const limited = api.request("GET", `${BASE}/users?page=1`);
    expect(limited.status).toBe(429);
    expect(limited.headers["retry-after"]).toBe("0");
    expect(api.request("GET", `${BASE}/users`).status).toBe(200);
  });

  it("refuses other hosts, bad fixtures and too many requests", () => {
    const api = createApi(fixture({ max_requests: 1 }));
    expect(() => api.request("GET", "https://example.com/users")).toThrow(TypeError);
    api.request("GET", `${BASE}/users`);
    expect(() => api.request("GET", `${BASE}/users`)).toThrow(RequestLimit);
    expect(() => createApi("{oops")).toThrow(FixtureError);
  });
});

describe("execJs with the REST sandbox", () => {
  it("lets the program fetch every page with top-level await", async () => {
    const code = `let url = "${BASE}/users", n = 0;
while (url) { const page = await (await fetch(url)).json(); n += page.data.length; url = page.next; }
console.log(n);`;
    const r = await execJs(code, fixture(), false, true);
    expect(r).toMatchObject({ status: "ok", stdout: "5\n" });
  });

  it("waits for requests that were not awaited", async () => {
    const r = await execJs(`fetch("${BASE}/users/3").then((r) => r.json()).then((u) => console.log(u.name));`, fixture(), true, true);
    expect(r).toMatchObject({ status: "ok", stdout: "U3\n" });
  });

  it("reports a bad fixture and the request limit as runtime errors", async () => {
    expect(await execJs("console.log(1)", "nope", false, true)).toMatchObject({ status: "runtime_error" });
    const loop = await execJs(`while (true) await fetch("${BASE}/users");`, fixture({ max_requests: 5 }), false, true);
    expect(loop.status).toBe("runtime_error");
    expect(loop.stderr).toContain("Too many requests");
  });

  it("has no fetch outside REST problems", async () => {
    const r = await execJs(`await fetch("${BASE}/users");`, "", false, false);
    expect(r.status).toBe("runtime_error");
  });
});
