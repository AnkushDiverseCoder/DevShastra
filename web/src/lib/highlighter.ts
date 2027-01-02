import "server-only";

import type { HighlighterCore } from "shiki/core";
import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

/** Languages used in content. Add one here (and to DownloadController's extension map) to support it. */
export const LANGUAGES = [
  "java", "javascript", "typescript", "tsx", "jsx", "bash", "shellscript", "sql", "yaml", "json",
  "xml", "properties", "dockerfile", "python", "html", "css", "nginx", "kotlin", "hcl", "ini",
];

let highlighter: Promise<HighlighterCore> | null = null;

/** One shared highlighter per server process. Uses the JavaScript regex engine (no WASM). */
export function getHighlighter() {
  highlighter ??= createHighlighterCore({
    engine: createJavaScriptRegexEngine(),
    themes: [import("@shikijs/themes/github-light"), import("@shikijs/themes/github-dark")],
    langs: [
      import("@shikijs/langs/java"),
      import("@shikijs/langs/javascript"),
      import("@shikijs/langs/typescript"),
      import("@shikijs/langs/tsx"),
      import("@shikijs/langs/jsx"),
      import("@shikijs/langs/shellscript"),
      import("@shikijs/langs/sql"),
      import("@shikijs/langs/yaml"),
      import("@shikijs/langs/json"),
      import("@shikijs/langs/xml"),
      import("@shikijs/langs/properties"),
      import("@shikijs/langs/dockerfile"),
      import("@shikijs/langs/python"),
      import("@shikijs/langs/html"),
      import("@shikijs/langs/css"),
      import("@shikijs/langs/nginx"),
      import("@shikijs/langs/kotlin"),
      import("@shikijs/langs/hcl"),
      import("@shikijs/langs/ini"),
    ],
  });
  return highlighter;
}
