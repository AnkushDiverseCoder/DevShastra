import type { ReactNode } from "react";

import { parseBlocks, parseInline, type Block, type Inline } from "@/lib/learn/mini-markdown";

/** Renders the Markdown subset of mini-markdown.ts as React elements (no HTML strings). */
export function MiniMarkdown({ text }: { text: string }) {
  return <>{blocks(parseBlocks(text))}</>;
}

export function MiniInline({ text }: { text: string }) {
  return <>{inlines(parseInline(text))}</>;
}

function inlines(list: Inline[]): ReactNode[] {
  return list.map((i, n) =>
    i.kind === "code" ? (
      <code key={n}>{i.text}</code>
    ) : i.kind === "strong" ? (
      <strong key={n}>{inlines(parseInline(i.text))}</strong>
    ) : i.kind === "em" ? (
      <em key={n}>{inlines(parseInline(i.text))}</em>
    ) : (
      i.text
    ),
  );
}

function blocks(list: Block[]): ReactNode[] {
  return list.map((b, n) =>
    b.kind === "p" ? (
      <p key={n}>{inlines(b.inlines)}</p>
    ) : b.kind === "quote" ? (
      <blockquote key={n}>{blocks(b.blocks)}</blockquote>
    ) : (
      <pre key={n} className="mini-pre" tabIndex={0} aria-label={`${b.lang} code`}>
        <code>{b.text}</code>
      </pre>
    ),
  );
}
