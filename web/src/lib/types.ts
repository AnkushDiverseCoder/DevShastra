// Shapes returned by the Spring Boot API (see api/.../PublicDtos.java and AdminDtos.java).

export type LevelCounts = { medium: number; hard: number; advanced: number; total: number };

export type SectionSummary = {
  slug: string;
  title: string;
  tagline: string;
  icon: string;
  position: number;
  topicCount: number;
};

export type TopicSummary = {
  slug: string;
  title: string;
  summary: string;
  position: number;
  readMinutes: number;
  status: "DRAFT" | "PUBLISHED";
  questionCounts: LevelCounts;
};

export type SectionDetail = Omit<SectionSummary, "topicCount"> & { topics: TopicSummary[]; library: EntrySummary[] };

export type TopicRef = { sectionSlug: string; slug: string; title: string };
export type DocLink = { title: string; url: string };

export type ProjectSummary = {
  slug: string;
  title: string;
  summary: string;
  level: Level;
  status: "DRAFT" | "PUBLISHED";
  sectionSlug: string | null;
  tags: string[];
  stack: string[];
  hasCode: boolean;
  kind: "PROJECT" | "TEMPLATE";
};

export type TopicDetail = {
  sectionSlug: string;
  sectionTitle: string;
  slug: string;
  title: string;
  summary: string;
  readMinutes: number;
  status: "DRAFT" | "PUBLISHED";
  lessonMdx: string;
  hasCheatsheet: boolean;
  docs: DocLink[];
  prerequisites: TopicRef[];
  tags: string[];
  prev: TopicRef | null;
  next: TopicRef | null;
  questionCounts: LevelCounts;
  projects: ProjectSummary[];
  updatedAt: string;
  library: EntrySummary[];
};

export type Cheatsheet = {
  sectionSlug: string;
  sectionTitle: string;
  slug: string;
  title: string;
  cheatsheetMdx: string;
  docs: DocLink[];
};

export type Level = "MEDIUM" | "HARD" | "ADVANCED";
export type QuestionType = "CONCEPT" | "OUTPUT" | "CODE" | "DEBUG" | "SCENARIO" | "INTERNALS";

export type Question = {
  key: string;
  position: number;
  level: Level;
  type: QuestionType;
  question: string;
  shortAnswer: string;
  answer: string;
  code: string;
  codeLang: string;
  followUps: string[];
  mistakes: string[];
  docsUrl: string;
  tags: string[];
};

export type ProjectDetail = Omit<ProjectSummary, "hasCode"> & {
  scaleTarget: string;
  readmeMdx: string;
  relatedTopics: TopicRef[];
  codeSizeBytes: number;
  updatedAt: string;
};

/** entries are paths like "errors/lazy-initialization-exception". */
export type Sitemap = { sections: string[]; topics: TopicRef[]; projects: string[]; entries: string[] };

export const ENTRY_KINDS = ["compare", "errors", "internals", "breakdowns"] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

export type EntrySummary = {
  kind: EntryKind;
  slug: string;
  title: string;
  summary: string;
  sectionSlug: string | null;
  status: "DRAFT" | "PUBLISHED";
  tags: string[];
};

export type EntryDetail = EntrySummary & {
  kindLabel: string;
  bodyMdx: string;
  docs: DocLink[];
  relatedTopics: TopicRef[];
  updatedAt: string;
};

export type LibraryKind = { kind: EntryKind; label: string; count: number };
export type LibraryList = { kind: EntryKind; label: string; entries: EntrySummary[] };

/** A topic with its number of output-prediction questions (PublicDtos.TrickyTopic). */
export type TrickyTopic = {
  sectionSlug: string;
  sectionTitle: string;
  topicSlug: string;
  topicTitle: string;
  puzzles: number;
};

export type MapNode = { key: string; sectionSlug: string; sectionTitle: string; slug: string; title: string };
export type PrerequisiteMap = { nodes: MapNode[]; edges: Array<{ from: string; to: string }> };

export type SearchHit = {
  kind: "topic" | "question" | "project" | EntryKind;
  title: string;
  snippet: string;
  sectionSlug: string | null;
  topicSlug: string | null;
  key: string;
};
