/**
 * Runtime proxy from the browser to the Spring Boot API (public search, downloads, learner and admin APIs).
 * The API needs no public domain: only this web app is exposed. API_INTERNAL_URL is read at run time,
 * so the same Docker image works in every environment.
 */

const API = process.env.API_INTERNAL_URL ?? "http://localhost:8080";

/** Only the learner session and the Google sign-in state cookies reach the API; nothing else the browser holds. */
const FORWARDED_COOKIES = new Set(["ds_session", "ds_oauth"]);

function forwardedCookies(header: string | null): string | null {
  if (!header) return null;
  const kept = header
    .split(";")
    .map((c) => c.trim())
    .filter((c) => FORWARDED_COOKIES.has(c.slice(0, c.indexOf("=")).trim()));
  return kept.length > 0 ? kept.join("; ") : null;
}

// Hop-by-hop headers must not be forwarded (RFC 9110 §7.6.1).
const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "host",
  "content-length",
]);

async function proxy(request: Request, { params }: RouteContext<"/api/[...path]">) {
  const { path } = await params;
  if (path.some((p) => p === ".." || p === ".")) return new Response("Bad path", { status: 400 });
  const incoming = new URL(request.url);
  const target = `${API}/api/${path.map(encodeURIComponent).join("/")}${incoming.search}`;

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase()) && key.toLowerCase() !== "cookie") headers.set(key, value);
  });
  const cookie = forwardedCookies(request.headers.get("cookie"));
  if (cookie) headers.set("cookie", cookie);
  headers.set("x-forwarded-host", incoming.host);
  headers.set("x-forwarded-proto", incoming.protocol.replace(":", ""));

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      // Stream uploads (project ZIPs) instead of buffering them.
      ...(hasBody ? { duplex: "half" } : {}),
      redirect: "manual",
      cache: "no-store",
    } as RequestInit);
  } catch {
    return Response.json(
      { title: "API unavailable", status: 502, detail: "The content API is not reachable right now." },
      { status: 502 },
    );
  }

  const out = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase()) && key.toLowerCase() !== "set-cookie") out.set(key, value);
  });
  // Each Set-Cookie must stay a separate header (they cannot be joined with commas).
  for (const c of upstream.headers.getSetCookie()) out.append("set-cookie", c);
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
}

export const GET = proxy;
export const HEAD = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
