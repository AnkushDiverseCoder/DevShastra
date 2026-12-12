/** Shapes of the portal API (api/src/main/java/dev/devshastra/learn/TrackDtos.java and MeController.java). */

export type LevelId = "basic" | "intermediate" | "advanced" | "interview";
export const LEVELS: LevelId[] = ["basic", "intermediate", "advanced", "interview"];
export type Review = "verified" | "needs-human-review";

export type LevelSummary = {
  level: LevelId;
  label: string;
  title: string;
  summary: string;
  lessons: number;
  items: number;
  problems: number;
  checkpoint: boolean;
};
export type CheckpointSummary = { title: string; summary: string; minutes: number; questions: number };
export type TrackSummary = {
  slug: string;
  title: string;
  tagline: string;
  icon: string;
  lessons: number;
  items: number;
  problems: number;
  levels: LevelSummary[];
};

export type LessonSummary = { slug: string; key: string; position: number; title: string; summary: string; minutes: number; review: Review };
export type SetSummary = {
  slug: string;
  key: string;
  position: number;
  title: string;
  summary: string;
  items: number;
  types: ItemType[];
  itemKeys: string[];
};
export type LevelDetail = {
  level: LevelId;
  label: string;
  title: string;
  summary: string;
  outcomes: string[];
  hasMistakes: boolean;
  lessons: LessonSummary[];
  sets: SetSummary[];
  problems: ProblemSummary[];
  checkpoint: CheckpointSummary | null;
};
export type TrackDetail = {
  slug: string;
  title: string;
  tagline: string;
  icon: string;
  passMark: number;
  roadmapMdx: string;
  librarySections: string[];
  levels: LevelDetail[];
};

export type Doc = { title: string; url: string };
export type LessonDetail = {
  track: string;
  trackTitle: string;
  level: LevelId;
  levelLabel: string;
  slug: string;
  key: string;
  title: string;
  summary: string;
  minutes: number;
  review: Review;
  prerequisites: string[];
  tags: string[];
  libraryTopic: string | null;
  docs: Doc[];
  bodyMdx: string;
  prev: LessonSummary | null;
  next: LessonSummary | null;
};
export type MistakesPage = { track: string; trackTitle: string; level: LevelId; levelLabel: string; mdx: string };

export type ItemType = "mcq" | "multi_select" | "output_prediction" | "fill_blank" | "flashcard";
export type PracticeItem = {
  id: string;
  type: ItemType;
  prompt: string;
  code?: string;
  codeLang?: string;
  options?: string[];
  answer?: number;
  answers?: number[];
  expected?: string;
  accept?: string[];
  blanks?: string[][];
  caseSensitive?: boolean;
  back?: string;
  explanation?: string;
  docs: string;
  review: Review;
  tags?: string[];
  topic?: string;
  /** An IAM scenario (request and policies); the item's code shows it as JSON. */
  iam?: unknown;
};
export type PracticeSetDetail = {
  track: string;
  trackTitle: string;
  level: LevelId;
  levelLabel: string;
  slug: string;
  key: string;
  title: string;
  summary: string;
  items: PracticeItem[];
};
export type ItemWithLocation = { item: PracticeItem; track: string; level: LevelId; set: string; setTitle: string };
export type IndexEntry = { key: string; kind: "lesson" | "set" | "problem"; track: string; level: LevelId; title: string };

// ---- Coding problems (Problem.java, ProblemGrading.java) ----

export type Difficulty = "easy" | "medium" | "hard";
export type ProblemSummary = { slug: string; key: string; position: number; title: string; summary: string; difficulty: Difficulty; tags: string[] };
export type Problem = {
  key: string;
  track: string;
  level: LevelId;
  slug: string;
  position: number;
  title: string;
  summary: string;
  difficulty: Difficulty;
  review: Review;
  tags: string[];
  statement: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string[];
  examples: { test: number; input: string; output: string; explanation: string }[];
  hints: string[];
  approach: string;
  complexity: { time: string; space: string };
  timeMs: number;
  docs: Doc[];
  tests: number;
  /** code: stdin → stdout program; sql: PGlite query or script; rest: program that calls the REST sandbox. */
  kind: "code" | "sql" | "rest";
  /** Languages a submission may use (java and cpp only through the local runner). */
  languages: string[];
  sql?: { mode: "query" | "script"; schema: string; check?: string; ordered: boolean; columns: string[] };
  /** Starting code for the editor, e.g. a broken query to fix. */
  starter?: string;
  /** REST problems: the sandbox's address and the endpoint the starter code calls. */
  rest?: { base: string; start: string };
};
export type TestInput = { no: number; input: string; example: boolean };
export type RunReport = { test: number; status: "ok" | "compile_error" | "runtime_error" | "time_limit" | "output_limit"; sha256?: string; timeMs: number };
export type Verdict = "accepted" | "wrong_answer" | "compile_error" | "runtime_error" | "time_limit" | "output_limit" | "not_run";
export type ProblemResult = {
  verdict: Verdict;
  passed: number;
  total: number;
  timeMs: number | null;
  tests: { no: number; verdict: Verdict; timeMs: number | null; example: boolean }[];
};
export type ProblemStat = { submissions: number; solved: boolean; lastVerdict: Verdict | null; hints: number };

/** Answers sent to the grader. */
export type Answer =
  | { choice: number }
  | { choices: number[] }
  | { text: string }
  | { blanks: string[] }
  | { knew: boolean };

export type LessonStatus = "in_progress" | "completed";

export type Profile = { id: string; displayName: string; createdAt: string; signInMethods: string[] };
export type ItemStat = { tries: number; lastCorrect: boolean };
export type ServerState = {
  profile: Profile;
  progress: Record<string, LessonStatus>;
  bookmarks: string[];
  noteKeys: string[];
  items: Record<string, ItemStat>;
  openMistakes: number;
  problems: Record<string, ProblemStat>;
  checkpoints: Record<string, CheckpointStat>;
  revisionDue: number;
};

// ---- Revision (SM-2) ----
export type RevisionCard = { itemKey: string; intervalDays: number; reps: number; dueAt: string; lastQuality: number; item: ItemWithLocation };
export type Revision = { due: number; total: number; nextDueAt: string | null; cards: RevisionCard[] };

// ---- Checkpoints (Checkpoints.java) ----

/** A checkpoint question as served: no answers. blanks is the number of ___ in a fill_blank prompt. */
export type CheckpointQuestion = {
  id: string;
  type: Exclude<ItemType, "flashcard">;
  prompt: string;
  code?: string;
  codeLang?: string;
  options?: string[];
  blanks?: number;
  topic: string;
};
export type CheckpointView = {
  track: string;
  trackTitle: string;
  level: LevelId;
  levelLabel: string;
  title: string;
  summary: string;
  minutes: number;
  passMark: number;
  questions: CheckpointQuestion[];
};
export type TopicScore = { topic: string; correct: number; total: number };
export type CheckpointResult = { correct: number; total: number; score: number; passMark: number; passed: boolean; topics: TopicScore[] };
/** Keyed "track/level". */
export type CheckpointStat = { best: number; passed: boolean; tries: number; lastAt: string };
export type Mistake = {
  itemKey: string;
  topic: string;
  wrongCount: number;
  firstWrongAt: string;
  lastWrongAt: string;
  lastRightAt: string | null;
  note: string;
  resolvedAt: string | null;
  item: ItemWithLocation | null;
};
export type Note = { lessonKey: string; body: string; updatedAt: string };
