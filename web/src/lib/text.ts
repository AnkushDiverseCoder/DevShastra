/** First sentence of a summary, for the one-line description under a page title. */
export function firstSentence(text: string): string {
  const clean = text.replace(/`/g, "").trim();
  const m = /^(.+?[.!?])(\s|$)/.exec(clean);
  return m ? m[1] : clean;
}
