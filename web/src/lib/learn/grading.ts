import type { Answer, PracticeItem } from "./types";

/**
 * Instant feedback in the browser. Mirrors api/.../learn/Grading.java, which is authoritative:
 * signed-in attempts are re-graded on the server. Both must pass shared/grading-vectors.json.
 */

export function normalizeOutput(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/^\n+/, "")
    .replace(/\n+$/, "");
}

export function normalizeBlank(text: string, caseSensitive: boolean): string {
  const s = text.trim().replace(/\s+/g, " ");
  return caseSensitive ? s : s.toLowerCase();
}

export function countBlanks(prompt: string): number {
  return prompt.split("___").length - 1;
}

export function isCorrect(item: PracticeItem, answer: Answer): boolean {
  switch (item.type) {
    case "mcq":
      return "choice" in answer && answer.choice === item.answer;
    case "multi_select": {
      if (!("choices" in answer)) return false;
      const given = new Set(answer.choices);
      const want = new Set(item.answers ?? []);
      return given.size === want.size && [...want].every((a) => given.has(a));
    }
    case "output_prediction": {
      if (!("text" in answer)) return false;
      const given = normalizeOutput(answer.text);
      return [item.expected ?? "", ...(item.accept ?? [])].some((e) => normalizeOutput(e) === given);
    }
    case "fill_blank": {
      if (!("blanks" in answer)) return false;
      const want = item.blanks ?? [];
      if (answer.blanks.length !== want.length) return false;
      const cs = item.caseSensitive === true;
      return want.every((accepted, i) =>
        accepted.some((a) => normalizeBlank(a, cs) === normalizeBlank(answer.blanks[i] ?? "", cs)),
      );
    }
    case "flashcard":
      return "knew" in answer && answer.knew;
  }
}

/** Label used to group mistakes: the explicit topic, else the first tag, else "general". */
export function mistakeTopic(item: PracticeItem): string {
  return item.topic?.trim() || item.tags?.[0] || "general";
}
