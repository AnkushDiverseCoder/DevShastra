import { ExternalLink, Sparkles } from "lucide-react";

import { type Source, uniqueSources } from "@/lib/sources";

/** Lists longer than this start closed (every link still prints and can be found with the keyboard). */
const OPEN_LIMIT = 8;

/** The last block of every content page: it says the text is AI-assisted and links to where the facts come from. */
export function SourcesNote({ sources }: { sources: Source[] }) {
  const list = uniqueSources(sources);
  const links = (
    <ul className="sources-list">
      {list.map((s) => (
        <li key={s.url}>
          <a href={s.url} target="_blank" rel="noopener noreferrer">
            {s.title} <ExternalLink size={12} aria-hidden />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </li>
      ))}
    </ul>
  );
  return (
    <section className="sources-note" aria-label="AI-assisted content and sources">
      <p>
        <Sparkles size={15} aria-hidden />
        <span>
          <strong>AI-assisted information.</strong> It can contain mistakes, so check anything important
          {list.length > 0 ? " against the sources." : " against the official docs."}
        </span>
      </p>
      {list.length > OPEN_LIMIT ? (
        <details>
          <summary>Sources ({list.length})</summary>
          {links}
        </details>
      ) : list.length > 0 ? (
        links
      ) : null}
    </section>
  );
}
