import { describe, expect, it } from "vitest";

import { itemSources, linksIn, sourceTitle, stackSources, uniqueSources } from "./sources";

describe("sources", () => {
  it("keeps the first title of a repeated link", () => {
    expect(uniqueSources([{ title: "A", url: "https://x.dev/a" }, { title: "B", url: "https://x.dev/a" }])).toEqual([
      { title: "A", url: "https://x.dev/a" },
    ]);
  });

  it("names a bare link by site, page and section", () => {
    expect(sourceTitle("https://www.postgresql.org/docs/current/sql-select.html#SQL-WITH")).toBe("postgresql.org: sql-select, SQL-WITH");
    expect(sourceTitle("https://nextjs.org/")).toBe("nextjs.org");
    expect(sourceTitle("https://x.dev/a%zz")).toBe("x.dev: a%zz");
  });

  it("uses a lesson's title for the same page", () => {
    const named = [{ title: "SELECT", url: "https://p.org/select.html" }];
    expect(itemSources(["https://p.org/select.html", "https://p.org/select.html", "https://p.org/b.html"], named)).toEqual([
      { title: "SELECT", url: "https://p.org/select.html" },
      { title: "p.org: b", url: "https://p.org/b.html" },
    ]);
  });

  it("reads links from Markdown, not from code blocks", () => {
    const md = "See [`format`](https://d.org/String.html#format(java.lang.String)) and [local](/x).\n```\n[no](https://no.org)\n```\n[b](https://b.org).";
    expect(linksIn(md)).toEqual([
      { title: "format", url: "https://d.org/String.html#format(java.lang.String)" },
      { title: "b", url: "https://b.org" },
    ]);
  });

  it("finds docs for a project's stack", () => {
    expect(stackSources(["Java 21", "Zod 4", "Unknown 3", "GitHub Actions"]).map((s) => s.title)).toEqual([
      "Java SE 21 documentation",
      "Zod",
      "GitHub Actions documentation",
    ]);
  });
});
