import type { QuestionType } from "./types";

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
