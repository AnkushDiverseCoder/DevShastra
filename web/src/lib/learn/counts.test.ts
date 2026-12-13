import { describe, expect, it } from "vitest";

import { countsLine, hasContent } from "./counts";

describe("countsLine", () => {
  it("lists only what the level has", () => {
    expect(countsLine({ lessons: 13, items: 60, problems: 9 })).toBe("13 lessons · 60 questions · 9 problems");
    expect(countsLine({ lessons: 0, items: 0, problems: 3 })).toBe("3 problems");
    expect(countsLine({ lessons: 0, items: 120, problems: 0 })).toBe("120 questions");
  });

  it("uses the singular for one", () => {
    expect(countsLine({ lessons: 1, items: 1, problems: 1 })).toBe("1 lesson · 1 question · 1 problem");
  });

  it("falls back to the empty text", () => {
    expect(countsLine({ lessons: 0, items: 0, problems: 0 })).toBe("Roadmap ready, lessons coming");
    expect(countsLine({ lessons: 0, items: 0, problems: 0 }, "Lessons coming")).toBe("Lessons coming");
  });
});

describe("hasContent", () => {
  it("counts problems and practice, not only lessons", () => {
    expect(hasContent({ lessons: 0, items: 0, problems: 4 })).toBe(true);
    expect(hasContent({ lessons: 0, items: 48, problems: 0 })).toBe(true);
    expect(hasContent({ lessons: 0, items: 0, problems: 0 })).toBe(false);
  });
});
