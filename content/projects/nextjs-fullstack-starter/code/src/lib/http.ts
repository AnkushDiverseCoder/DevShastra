/**
 * Helpers for route handlers: RFC 9457 problem+json errors, safe JSON parsing and a wrapper that
 * adds a request id and turns unexpected errors into a generic 500 (logged, never leaked).
 */

const MAX_BODY_BYTES = 64 * 1024;
const SAFE_ID = /^[A-Za-z0-9._-]{8,64}$/;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

const TITLES: Record<number, string> = {
  400: "Bad Request",
  404: "Not Found",
  409: "Conflict",
  413: "Content Too Large",
  415: "Unsupported Media Type",
  500: "Internal Server Error",
  503: "Service Unavailable",
};

export function problem(status: number, detail: string, extra: Record<string, unknown> = {}) {
  return Response.json(
    { title: TITLES[status] ?? "Error", status, detail, ...extra },
    { status, headers: { "content-type": "application/problem+json" } },
  );
}

/** Reads a JSON body of at most 64 KB. */
export async function readJson(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    throw new HttpError(415, "Send the body as application/json.");
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) throw new HttpError(413, "The body is too large.");
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "The body is not valid JSON.");
  }
}

type Handler<C> = (request: Request, context: C) => Promise<Response>;

export function route<C>(handler: Handler<C>): Handler<C> {
  return async (request, context) => {
    const given = request.headers.get("x-request-id");
    const requestId = given && SAFE_ID.test(given) ? given : crypto.randomUUID();
    let response: Response;
    try {
      response = await handler(request, context);
    } catch (e) {
      if (e instanceof HttpError) {
        response = problem(e.status, e.message, e.extra);
      } else {
        console.error(
          JSON.stringify({ level: "error", requestId, method: request.method, url: request.url, error: e instanceof Error ? e.stack : String(e) }),
        );
        response = problem(500, "Something went wrong. Try again later.");
      }
    }
    response.headers.set("x-request-id", requestId);
    return response;
  };
}
