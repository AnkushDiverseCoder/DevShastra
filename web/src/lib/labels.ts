import type { EntryKind, QuestionType } from "./types";

export const TYPE_LABELS: Record<QuestionType, string> = {
  CONCEPT: "Concept",
  OUTPUT: "Output",
  CODE: "Write code",
  DEBUG: "Debug",
  SCENARIO: "Scenario",
  INTERNALS: "Internals",
};

export const SITE = {
  name: "DevShastra",
  tagline: "Jugaad nahi, production-grade.",
  description:
    "Free, organised developer library: Java, Spring Boot, DSA, system design and more. From scratch to internals, top interview questions, cheat sheets and production-grade projects.",
};

/** The four libraries: URL segment → name, one-line description and icon (see SectionIcon). */
export const LIBRARIES: Record<EntryKind, { label: string; blurb: string; icon: string; empty: string }> = {
  compare: {
    label: "X vs Y",
    blurb: "Side-by-side comparisons: what each one is, how it works inside and exactly when to pick which.",
    icon: "scale",
    empty: "Comparisons are being written.",
  },
  errors: {
    label: "Error encyclopedia",
    blurb: "Real error messages explained: what they mean, why they happen, how to fix them and how to never see them again.",
    icon: "bug",
    empty: "Error guides are being written.",
  },
  internals: {
    label: "Under the hood",
    blurb: "Diagrams of how things really work inside: HashMap, the JVM, the event loop, Spring's proxies and more.",
    icon: "cog",
    empty: "Under-the-hood guides are being written.",
  },
  breakdowns: {
    label: "System design breakdowns",
    blurb: "Real-world systems designed step by step in nine parts: requirements, estimates, data model, APIs, architecture and trade-offs.",
    icon: "network",
    empty: "Breakdowns are being written.",
  },
};
