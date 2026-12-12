import { describe, expect, it } from "vitest";

import { parseBlocks, parseInline } from "./mini-markdown";

describe("mini markdown", () => {
  it("parses inline marks", () => {
    expect(parseInline("Use `a*b` with **care** and *one* or _two_ snake_case")).toEqual([
      { kind: "text", text: "Use " },
      { kind: "code", text: "a*b" },
      { kind: "text", text: " with " },
      { kind: "strong", text: "care" },
      { kind: "text", text: " and " },
      { kind: "em", text: "one" },
      { kind: "text", text: " or " },
      { kind: "em", text: "two" },
      { kind: "text", text: " snake_case" },
    ]);
  });

  it("parses quotes, fences and paragraphs", () => {
    const b = parseBlocks("> The **tentative** deal.\n\nWhat does it mean?\n```sql\nselect 1;\n```");
    expect(b).toEqual([
      { kind: "quote", blocks: [{ kind: "p", inlines: [{ kind: "text", text: "The " }, { kind: "strong", text: "tentative" }, { kind: "text", text: " deal." }] }] },
      { kind: "p", inlines: [{ kind: "text", text: "What does it mean?" }] },
      { kind: "pre", lang: "sql", text: "select 1;" },
    ]);
  });

  it("keeps markup as text", () => {
    expect(parseBlocks("<img src=x onerror=alert(1)>")).toEqual([
      { kind: "p", inlines: [{ kind: "text", text: "<img src=x onerror=alert(1)>" }] },
    ]);
  });
});
