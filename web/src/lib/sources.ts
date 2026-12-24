/** Source links for the note at the end of every content page (components/SourcesNote.tsx). */

export type Source = { title: string; url: string };

/** Drops repeated URLs. The first title wins, so pass titled links before bare ones. */
export function uniqueSources(list: Source[]): Source[] {
  const seen = new Set<string>();
  return list.filter((s) => !seen.has(s.url) && seen.add(s.url));
}

/** A readable name for a link that has no title: "postgresql.org: sql-select, SQL-WITH". */
export function sourceTitle(url: string): string {
  const u = new URL(url);
  const host = u.hostname.replace(/^www\./, "");
  const page = (u.pathname.split("/").filter(Boolean).pop() ?? "").replace(/\.(html?|pdf|md)$/, "");
  const parts = [page, u.hash.slice(1)].filter(Boolean).map(decode);
  return parts.length > 0 ? `${host}: ${parts.join(", ")}` : host;
}

function decode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Sources of practice items: one URL each, named from the level's lessons where a lesson links the same page. */
export function itemSources(urls: string[], named: Source[] = []): Source[] {
  const titles = new Map(named.map((s) => [s.url, s.title]));
  return uniqueSources(urls.map((url) => ({ url, title: titles.get(url) ?? sourceTitle(url) })));
}

const LINK = /\[([^\]]+)\]\((https:\/\/(?:[^()\s]|\([^()\s]*\))+)\)/g;

/** The https links written in a Markdown body, outside code blocks. */
export function linksIn(markdown: string): Source[] {
  const text = markdown.replace(/^```[\s\S]*?^```/gm, "");
  return uniqueSources([...text.matchAll(LINK)].map((m) => ({ title: m[1].replace(/[`*]/g, ""), url: m[2] })));
}

/** Official docs by the names projects use in `stack` (a version after the name is ignored). */
const STACK_DOCS: Record<string, Source> = {
  Java: { title: "Java SE 21 documentation", url: "https://docs.oracle.com/en/java/javase/21/" },
  "Spring Boot": { title: "Spring Boot documentation", url: "https://docs.spring.io/spring-boot/" },
  PostgreSQL: { title: "PostgreSQL 18 documentation", url: "https://www.postgresql.org/docs/18/" },
  "Next.js": { title: "Next.js documentation", url: "https://nextjs.org/docs" },
  React: { title: "React reference", url: "https://react.dev/reference/react" },
  Express: { title: "Express", url: "https://expressjs.com/" },
  "Node.js": { title: "Node.js 24 documentation", url: "https://nodejs.org/docs/latest-v24.x/api/" },
  "node-postgres": { title: "node-postgres", url: "https://node-postgres.com/" },
  TypeScript: { title: "TypeScript documentation", url: "https://www.typescriptlang.org/docs/" },
  Zod: { title: "Zod", url: "https://zod.dev/" },
  Docker: { title: "Docker documentation", url: "https://docs.docker.com/" },
  "GitHub Actions": { title: "GitHub Actions documentation", url: "https://docs.github.com/en/actions" },
};

export function stackSources(stack: string[]): Source[] {
  return stack.flatMap((s) => STACK_DOCS[s.replace(/\s+\d[\d.]*$/, "")] ?? []);
}
