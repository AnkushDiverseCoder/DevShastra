import "server-only";

import { evaluate } from "@mdx-js/mdx";
import rehypeShikiFromHighlighter from "@shikijs/rehype/core";
import { cacheLife } from "next/cache";
import type { ComponentProps, ReactNode } from "react";
import * as runtime from "react/jsx-runtime";
import remarkGfm from "remark-gfm";

import { Callout } from "@/components/mdx/Callout";
import { Card, Sheet } from "@/components/mdx/Cheatsheet";
import { CodeBlock } from "@/components/mdx/CodeBlock";
import { Mermaid } from "@/components/mdx/Mermaid";

import { getHighlighter } from "./highlighter";
import { remarkMermaid, remarkSafeMdx } from "./mdx-plugins";

const components = {
  Callout,
  Sheet,
  Card,
  Mermaid,
  pre: (props: ComponentProps<"pre">) => <CodeBlock {...props} />,
  a: ({ href, children, ...rest }: ComponentProps<"a">) => {
    const external = typeof href === "string" && /^https?:\/\//.test(href);
    return (
      <a href={href} {...rest} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        {children}
      </a>
    );
  },
  table: (props: ComponentProps<"table">) => (
    <div className="table-wrap">
      <table {...props} />
    </div>
  ),
  // A blank corner cell in a comparison table still needs a name for screen readers.
  th: ({ children, ...rest }: ComponentProps<"th">) => (
    <th {...rest}>{isBlank(children) ? <span className="sr-only">Aspect</span> : children}</th>
  ),
  // GitHub task lists render disabled checkboxes; give each a state a screen reader can announce.
  input: (props: ComponentProps<"input">) =>
    props.type === "checkbox" ? (
      <input {...props} aria-label={props.checked ? "Done" : "Not done"} />
    ) : (
      <input {...props} />
    ),
};

function isBlank(children: ReactNode): boolean {
  if (children == null || children === false) return true;
  if (typeof children === "string") return children.trim() === "";
  if (Array.isArray(children)) return children.every(isBlank);
  return false;
}

async function compile(source: string, format: "mdx" | "md") {
  const highlighter = await getHighlighter();
  const { default: Content } = await evaluate(source, {
    ...runtime,
    format,
    remarkPlugins: [remarkGfm, remarkSafeMdx, remarkMermaid],
    rehypePlugins: [
      [
        rehypeShikiFromHighlighter,
        highlighter,
        {
          themes: { light: "github-light", dark: "github-dark" },
          defaultColor: "light",
          fallbackLanguage: "text",
          addLanguageClass: true,
        },
      ],
    ],
  });
  return <Content components={components} />;
}

/** Renders lesson, cheat sheet or README content (MDX with the allowed components). */
export async function renderMdx(source: string): Promise<ReactNode> {
  "use cache";
  cacheLife("max"); // keyed by the source text, so edited content gets a new entry
  if (!source.trim()) return null;
  try {
    return await compile(source, "mdx");
  } catch (error) {
    return <ContentError error={error} />;
  }
}

/** Renders plain Markdown (question text and answers). `<` and `{` are treated as text. */
export async function renderMarkdown(source: string): Promise<ReactNode> {
  "use cache";
  cacheLife("max");
  if (!source.trim()) return null;
  try {
    return await compile(source, "md");
  } catch (error) {
    return <ContentError error={error} />;
  }
}

/** Renders one code snippet with highlighting and a copy button. */
export async function renderCode(code: string, lang: string): Promise<ReactNode> {
  "use cache";
  cacheLife("max");
  if (!code.trim()) return null;
  const fence = "````";
  return renderMarkdown(`${fence}${lang || "text"}\n${code}\n${fence}`);
}

function ContentError({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : String(error);
  return (
    <div role="alert" className="callout callout-warn">
      <strong>This content could not be rendered.</strong>
      <pre className="mt-2 whitespace-pre-wrap text-xs">{message}</pre>
    </div>
  );
}

/** Uncached render for the admin preview, so drafts being typed do not fill the cache. */
export async function renderPreview(source: string, format: "mdx" | "md" = "mdx"): Promise<ReactNode> {
  if (!source.trim()) return null;
  try {
    return await compile(source, format);
  } catch (error) {
    return <ContentError error={error} />;
  }
}
