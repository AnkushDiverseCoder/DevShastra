import type { ErrorRequestHandler, RequestHandler, Response } from "express";

/** Every error response is RFC 9457 problem+json. */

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
  413: "Content Too Large",
  415: "Unsupported Media Type",
  500: "Internal Server Error",
};

export function sendProblem(res: Response, status: number, detail: string, extra: Record<string, unknown> = {}) {
  res.status(status).type("application/problem+json").json({ title: TITLES[status] ?? "Error", status, detail, ...extra });
}

export const notFound: RequestHandler = (req, res) => sendProblem(res, 404, `No route for ${req.method} ${req.path}.`);

/** Last middleware. Express 5 sends errors thrown in async handlers here automatically. */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof HttpError) return sendProblem(res, err.status, err.message, err.extra);
  // Errors from express.json(): body too large, bad JSON.
  const e = err as { type?: string; status?: number };
  if (e.type === "entity.too.large") return sendProblem(res, 413, "The body is too large.");
  if (e.type === "entity.parse.failed") return sendProblem(res, 400, "The body is not valid JSON.");
  req.log.error({ err }, "unhandled error");
  sendProblem(res, 500, "Something went wrong. Try again later.");
};
