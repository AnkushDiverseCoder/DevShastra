// REST sandbox: a deterministic mock of https://api.devshastra.test, built from a test's fixture (the test's .in file,
// JSON). Shared by the JS worker (src/lib/learn/run/js-exec.ts), the Python worker (python.mjs) and
// scripts/verify-solutions.mjs, so the browser and the reference-solution check see exactly the same responses.
// Plain JavaScript in public/ for the same reason as sql-core.mjs: module workers import it as is.
//
// Fixture:
//   {
//     "page_size": 3,                             // items per page (default 3)
//     "collections": { "users": [{ "id": 1, ... }] },
//     "children": { "users/orders": "user_id" },  // GET /users/1/orders lists orders whose user_id is 1
//     "unlisted": ["orders"],                     // GET /orders is 404; /orders/<id> and /users/1/orders still work
//     "faults": [{ "path": "/users?page=2", "status": [503, 429] }],  // returned in turn before the real answer
//     "empty_last_page": true,                    // the last page's next link points to one more, empty page
//     "max_requests": 300                         // more requests than this stop the program (default 2000)
//   }
//
// Endpoints (GET only):
//   /<collection>?page=N&field=value  -> 200 { "data": [...], "next": "<url of page N+1>" | null }
//   /<collection>/<id>                -> 200 the item, or 404 { "error": "not found" }
//   /<collection>/<id>/<child>        -> 200 a page of children, or 404 if the parent does not exist
// Query parameters other than page filter on top-level fields by equality (compared as strings).

export const BASE = "https://api.devshastra.test";
const DEFAULT_PAGE_SIZE = 3;
const DEFAULT_MAX_REQUESTS = 2000;
const FAULT_BODY = { 429: "rate limited", 500: "server error", 502: "bad gateway", 503: "unavailable" };

export class FixtureError extends Error {}
/** Thrown when the program sends more requests than the fixture allows; it ends the run as a runtime error. */
export class RequestLimit extends Error {}

/** Path plus sorted query, with page defaulting to 1, so /users and /users?page=1 are the same request. */
function canonical(url) {
  const params = [...url.searchParams].filter(([k]) => k !== "page");
  params.push(["page", url.searchParams.get("page") ?? "1"]);
  params.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return url.pathname.replace(/\/+$/, "") + "?" + params.map(([k, v]) => `${k}=${v}`).join("&");
}

export function createApi(fixtureText) {
  let fx;
  try {
    fx = JSON.parse(fixtureText);
  } catch (e) {
    throw new FixtureError(`The API data is not valid JSON: ${e.message}`);
  }
  if (fx === null || typeof fx !== "object" || Array.isArray(fx)) throw new FixtureError("The API data must be a JSON object.");
  const collections = fx.collections ?? {};
  const children = fx.children ?? {};
  const unlisted = new Set(fx.unlisted ?? []);
  const pageSize = Number.isInteger(fx.page_size) && fx.page_size > 0 ? fx.page_size : DEFAULT_PAGE_SIZE;
  const maxRequests = Number.isInteger(fx.max_requests) && fx.max_requests > 0 ? fx.max_requests : DEFAULT_MAX_REQUESTS;
  const faults = new Map();
  for (const f of fx.faults ?? []) faults.set(canonical(new URL(f.path, BASE)), [...f.status]);
  let count = 0;

  /** @type {(status: number, body: unknown, headers?: Record<string, string>) => { status: number, headers: Record<string, string>, body: string }} */
  const json = (status, body, headers = {}) => ({
    status,
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

  function page(items, url) {
    const filters = [...url.searchParams].filter(([k]) => k !== "page");
    const rows = items.filter((it) => filters.every(([k, v]) => it !== null && typeof it === "object" && String(it[k]) === v));
    const raw = url.searchParams.get("page") ?? "1";
    const n = /^[1-9]\d*$/.test(raw) ? Number(raw) : NaN;
    if (Number.isNaN(n)) return json(400, { error: "page must be a positive integer" });
    const pages = Math.ceil(rows.length / pageSize);
    const data = rows.slice((n - 1) * pageSize, n * pageSize);
    const more = n < pages || (fx.empty_last_page === true && pages > 0 && n === pages);
    let next = null;
    if (more) {
      const q = new URLSearchParams(filters);
      q.set("page", String(n + 1));
      next = `${BASE}${url.pathname.replace(/\/+$/, "")}?${q}`;
    }
    return json(200, { data, next });
  }

  /** One request. Returns { status, headers, body } with body as JSON text. Throws TypeError for other hosts. */
  function request(method, href) {
    let url;
    try {
      url = new URL(href);
    } catch {
      throw new TypeError(`Invalid URL: ${href}. Use the full address, starting with ${BASE}`);
    }
    if (url.origin !== BASE) throw new TypeError(`Only ${BASE} can be reached from the sandbox (got ${url.origin}).`);
    count++;
    if (count > maxRequests) throw new RequestLimit(`Too many requests: this API allows ${maxRequests} per run.`);
    if (method.toUpperCase() !== "GET") return json(405, { error: "method not allowed" }, { allow: "GET" });

    const key = canonical(url);
    const queued = faults.get(key);
    if (queued?.length) {
      const status = queued.shift();
      return json(status, { error: FAULT_BODY[status] ?? "error" }, status === 429 ? { "retry-after": "0" } : {});
    }

    const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    const [name, id, child] = parts;
    const items = Object.hasOwn(collections, name ?? "") ? collections[name] : undefined;
    if (!items || parts.length > 3) return json(404, { error: "no such endpoint" });
    if (parts.length === 1) return unlisted.has(name) ? json(404, { error: "no such endpoint" }) : page(items, url);
    const item = items.find((it) => String(it?.id) === id);
    if (parts.length === 2) return item ? json(200, item) : json(404, { error: "not found" });
    const link = children[`${name}/${child}`];
    if (!link || !Object.hasOwn(collections, child)) return json(404, { error: "no such endpoint" });
    if (!item) return json(404, { error: "not found" });
    return page(collections[child].filter((c) => String(c?.[link]) === id), url);
  }

  return {
    request,
    get count() {
      return count;
    },
  };
}

/** A fetch() for the JS runner and the Node preload. Returns real Response objects. */
export function mockFetch(api) {
  return async function fetch(input, init = {}) {
    const href = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url;
    const method = init.method ?? (typeof input === "object" && input !== null && !(input instanceof URL) ? input.method : undefined) ?? "GET";
    const r = api.request(String(method), String(href));
    return new Response(r.body, { status: r.status, headers: r.headers });
  };
}

/**
 * The request as one JSON string, for the Python side: {"status", "headers", "body"}, or {"error"} for a refused
 * connection, or {"fatal"} when the request limit is hit.
 */
export function requestJson(api, method, href) {
  try {
    return JSON.stringify(api.request(method, href));
  } catch (e) {
    if (e instanceof RequestLimit) return JSON.stringify({ fatal: e.message });
    return JSON.stringify({ error: e instanceof Error ? e.message : String(e) });
  }
}

/** A small stand-in for the requests library. The host sets _transport(method, url) -> JSON text from requestJson. */
export const REQUESTS_PY = String.raw`
"""A small stand-in for the requests library: it talks only to the DevShastra REST sandbox."""
import json as _json
from urllib.parse import urlencode as _urlencode

_transport = None  # set by the host

_REASONS = {200: "OK", 400: "Bad Request", 404: "Not Found", 405: "Method Not Allowed", 429: "Too Many Requests",
            500: "Internal Server Error", 502: "Bad Gateway", 503: "Service Unavailable"}


class RequestException(IOError):
    def __init__(self, *args, response=None, **kwargs):
        super().__init__(*args)
        self.response = response


class HTTPError(RequestException):
    pass


class ConnectionError(RequestException):
    pass


class Timeout(RequestException):
    pass


class JSONDecodeError(RequestException, ValueError):
    pass


class _Exceptions:
    RequestException = RequestException
    HTTPError = HTTPError
    ConnectionError = ConnectionError
    Timeout = Timeout
    JSONDecodeError = JSONDecodeError


exceptions = _Exceptions()


class _Headers(dict):
    def __init__(self, items):
        super().__init__((k.lower(), v) for k, v in items.items())

    def __getitem__(self, key):
        return super().__getitem__(key.lower())

    def get(self, key, default=None):
        return super().get(key.lower(), default)

    def __contains__(self, key):
        return super().__contains__(key.lower())


class Response:
    def __init__(self, url, status, headers, text):
        self.url = url
        self.status_code = status
        self.headers = _Headers(headers)
        self.text = text
        self.content = text.encode("utf-8")
        self.encoding = "utf-8"
        self.reason = _REASONS.get(status, "")

    @property
    def ok(self):
        return self.status_code < 400

    def json(self, **kwargs):
        try:
            return _json.loads(self.text, **kwargs)
        except ValueError as e:
            raise JSONDecodeError(str(e), response=self)

    def raise_for_status(self):
        if self.status_code >= 400:
            side = "Client" if self.status_code < 500 else "Server"
            raise HTTPError(f"{self.status_code} {side} Error: {self.reason} for url: {self.url}", response=self)

    def __repr__(self):
        return f"<Response [{self.status_code}]>"


def request(method, url, params=None, headers=None, timeout=None, **kwargs):
    if params:
        url = url + ("&" if "?" in url else "?") + _urlencode(params, doseq=True)
    reply = _json.loads(_transport(method.upper(), url))
    if "fatal" in reply:
        raise RuntimeError(reply["fatal"])
    if "error" in reply:
        raise ConnectionError(reply["error"])
    return Response(url, reply["status"], reply["headers"], reply["body"])


def get(url, params=None, **kwargs):
    return request("GET", url, params=params, **kwargs)


def post(url, data=None, json=None, **kwargs):
    return request("POST", url, **kwargs)


def put(url, data=None, **kwargs):
    return request("PUT", url, **kwargs)


def patch(url, data=None, **kwargs):
    return request("PATCH", url, **kwargs)


def delete(url, **kwargs):
    return request("DELETE", url, **kwargs)


class Session:
    def __init__(self):
        self.headers = {}

    def request(self, method, url, **kwargs):
        return request(method, url, **kwargs)

    def get(self, url, params=None, **kwargs):
        return request("GET", url, params=params, **kwargs)

    def close(self):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()
`;
