/** What a track or level holds, for the card footers on /learn and the track page. */
export type ContentCounts = { lessons: number; items: number; problems: number };

export function hasContent(c: ContentCounts): boolean {
  return c.lessons + c.items + c.problems > 0;
}

/** "13 lessons · 60 questions · 9 problems", leaving out zeros. Empty: "Roadmap ready, lessons coming". */
export function countsLine(c: ContentCounts, empty = "Roadmap ready, lessons coming"): string {
  const parts = [
    [c.lessons, "lesson"],
    [c.items, "question"],
    [c.problems, "problem"],
  ]
    .filter(([n]) => (n as number) > 0)
    .map(([n, word]) => `${n} ${word}${n === 1 ? "" : "s"}`);
  return parts.length > 0 ? parts.join(" · ") : empty;
}
