import { timingSafeEqual } from "node:crypto";

import { revalidateTag } from "next/cache";

/**
 * Called by the Spring Boot API after an admin change is committed:
 *   POST /internal/revalidate  { "tags": ["topic:java-core/how-java-runs", ...] }
 *   header x-revalidate-secret: <REVALIDATE_SECRET>
 * The tags are expired at once ({ expire: 0 }); the API then requests the affected pages so they are
 * rebuilt before any reader arrives.
 */

const KINDS = "(compare|errors|internals|breakdowns)";
const TAG = new RegExp(
  `^(content|learn|sections|projects|sitemap|map|tricky|section:[a-z0-9-]+|project:[a-z0-9-]+|topic:[a-z0-9-]+/[a-z0-9-]+|library:${KINDS}|entry:${KINDS}/[a-z0-9-]+)$`,
);

function sameSecret(given: string | null, expected: string) {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || secret.length < 32) {
    return Response.json({ error: "Revalidation is not configured" }, { status: 503 });
  }
  if (!sameSecret(request.headers.get("x-revalidate-secret"), secret)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  let tags: unknown;
  try {
    tags = ((await request.json()) as { tags?: unknown }).tags;
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400 });
  }
  if (!Array.isArray(tags) || tags.length === 0 || tags.length > 200 || !tags.every((t) => typeof t === "string" && TAG.test(t))) {
    return Response.json({ error: "tags must be a non-empty list of known tags" }, { status: 400 });
  }

  for (const tag of new Set(tags as string[])) revalidateTag(tag, { expire: 0 });
  return Response.json({ revalidated: tags.length });
}
