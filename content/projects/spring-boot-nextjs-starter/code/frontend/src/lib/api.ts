import "server-only";

/**
 * Typed client for the backend. Runs only on the Next.js server: the browser never talks to the
 * backend, so there is no CORS to configure and the backend can stay on a private network.
 */

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:8080";
const TIMEOUT_MS = 5000;

export type Note = { id: number; title: string; body: string; createdAt: string; updatedAt: string };
export type NotePage = { items: Note[]; nextCursor: number | null };

/** An RFC 9457 problem returned by the backend. fields holds per-field validation messages. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(BACKEND_URL + path, {
    ...init,
    headers: { accept: "application/json", ...(init.body ? { "content-type": "application/json" } : {}), ...init.headers },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    const problem = (await res.json().catch(() => ({}))) as { detail?: string; fields?: Record<string, string> };
    throw new ApiError(res.status, problem.detail ?? `Backend returned ${res.status}`, problem.fields);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const listNotes = (cursor?: string, limit = 10) =>
  call<NotePage>(`/api/notes?limit=${limit}${cursor && /^\d+$/.test(cursor) ? `&cursor=${cursor}` : ""}`);

export const createNote = (title: string, body: string) =>
  call<Note>("/api/notes", { method: "POST", body: JSON.stringify({ title, body }) });

export const deleteNote = (id: number) => call<void>(`/api/notes/${id}`, { method: "DELETE" });
