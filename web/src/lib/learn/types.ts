/** Shapes of the portal API (api/src/main/java/dev/devshastra/learn/TrackDtos.java and MeController.java). */

export type LevelId = "basic" | "intermediate" | "advanced" | "interview";
export const LEVELS: LevelId[] = ["basic", "intermediate", "advanced", "interview"];
export type Review = "verified" | "needs-human-review";

export type LevelSummary = { level: LevelId; label: string; title: string; summary: string; lessons: number; items: number };
export type TrackSummary = {
  slug: string;
  title: string;
  tagline: string;
  icon: string;
  lessons: number;
  items: number;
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
export type IndexEntry = { key: string; kind: "lesson" | "set"; track: string; level: LevelId; title: string };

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
};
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
