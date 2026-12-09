"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, useEffect, useState } from "react";

import type { SearchHit } from "@/lib/types";

/** Snippets mark matches with « and »; render those as <mark> without using HTML. */
function Highlight({ text }: { text: string }) {
  const parts = text.split(/«|»/);
  return (
    <>
      {parts.map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : <Fragment key={i}>{part}</Fragment>))}
    </>
  );
}

function href(hit: SearchHit) {
  if (hit.kind === "project") return `/projects/${hit.key}`;
  if (hit.kind !== "topic" && hit.kind !== "question") return `/${hit.kind}/${hit.key}`;
  const base = `/${hit.sectionSlug}/${hit.topicSlug}`;
  return hit.kind === "question" ? `${base}#q-${hit.key}` : base;
}

export function SearchView() {
  const params = useSearchParams();
  const router = useRouter();
  const initial = params.get("q") ?? "";
  const [query, setQuery] = useState(initial);
  const [result, setResult] = useState<{ q: string; hits: SearchHit[] } | null>(null);
  const [error, setError] = useState(false);
  const trimmed = query.trim();
  // Only show results that belong to what is typed now.
  const hits = trimmed.length >= 2 && result?.q === trimmed ? result.hits : null;

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&limit=30`, { signal: controller.signal });
        if (!res.ok) throw new Error(String(res.status));
        setResult({ q, hits: (await res.json()) as SearchHit[] });
        setError(false);
        router.replace(`/search?q=${encodeURIComponent(q)}`, { scroll: false });
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, router]);

  return (
    <div className="mt-6">
      <input
        type="search"
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Try: class loader, HashMap resize, JWT…"
        className="input text-base"
        aria-label="Search"
      />
      {error ? <p className="mt-4 text-sm text-muted">Search is unavailable right now. Try again in a moment.</p> : null}
      {hits && hits.length === 0 ? <p className="mt-6 text-muted">No results for “{query.trim()}”.</p> : null}
      {hits && hits.length > 0 ? (
        <ul className="mt-6 space-y-3">
          {hits.map((hit) => (
            <li key={`${hit.kind}:${hit.sectionSlug}:${hit.topicSlug}:${hit.key}`}>
              <Link href={href(hit)} className="search-hit">
                <span className="badge badge-type">{hit.kind}</span>
                <span className="search-hit-title">{hit.title}</span>
                <span className="search-hit-snippet">
                  <Highlight text={hit.snippet} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
