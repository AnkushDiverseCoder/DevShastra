/**
 * Runs once when the server starts. In Docker the image is built without the API (Dokploy builds
 * cannot reach it), so pages are prerendered empty. Right after start-up this expires every content
 * tag and requests every page, so the first real visitor already gets a fully cached page.
 * It retries until the API is up, so the start order of the two apps does not matter.
 */
export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.DEVSHASTRA_REFRESH_ON_START === "0") return;
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return;

  const self = `http://127.0.0.1:${process.env.PORT ?? 3000}`;
  const api = process.env.API_INTERNAL_URL ?? "http://localhost:8080";

  async function refresh(attempt: number): Promise<void> {
    try {
      const sitemap = (await fetch(`${api}/api/sitemap`, { cache: "no-store" }).then((r) => {
        if (!r.ok) throw new Error(`API ${r.status}`);
        return r.json();
      })) as { sections: string[]; topics: Array<{ sectionSlug: string; slug: string }>; projects: string[]; entries?: string[] };

      const tricky = (await fetch(`${api}/api/tricky-code`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : []))) as Array<{
        sectionSlug: string;
        topicSlug: string;
      }>;

      const res = await fetch(`${self}/internal/revalidate`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-revalidate-secret": secret! },
        body: JSON.stringify({ tags: ["content"] }),
      });
      if (!res.ok) throw new Error(`revalidate ${res.status}`);

      const paths = [
        "/",
        "/projects",
        "/templates",
        "/library",
        "/compare",
        "/errors",
        "/internals",
        "/breakdowns",
        "/tricky-code",
        "/map",
        "/sitemap.xml",
        ...sitemap.sections.map((s) => `/${s}`),
        ...sitemap.topics.flatMap((t) => [`/${t.sectionSlug}/${t.slug}`, `/${t.sectionSlug}/${t.slug}/cheatsheet`]),
        ...tricky.map((t) => `/tricky-code/${t.sectionSlug}/${t.topicSlug}`),
        ...sitemap.projects.map((p) => `/projects/${p}`),
        ...(sitemap.entries ?? []).map((e) => `/${e}`),
      ];
      // A few at a time: rendering keeps the only thread busy, and visitors wait behind it.
      for (let i = 0; i < paths.length; i += 3) {
        await Promise.all(paths.slice(i, i + 3).map((p) => fetch(self + p).then((r) => r.arrayBuffer()).catch(() => null)));
      }
      console.log(`[devshastra] cache filled on start-up: ${paths.length} pages`);
    } catch (error) {
      if (attempt >= 40) {
        console.warn("[devshastra] start-up cache fill gave up:", error);
        return;
      }
      setTimeout(() => refresh(attempt + 1), Math.min(30_000, 1000 * 2 ** Math.min(attempt, 5)));
    }
  }

  // Do not block start-up: the server must be listening before it can call itself.
  setTimeout(() => refresh(0), 1500);
}
