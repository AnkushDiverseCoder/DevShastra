import { describe, expect, it } from "vitest";

import { addGuestAttempt, addGuestHint, addGuestSubmission, emptyGuest, guestProblemStats, hasGuestData, MAX_GUEST_ATTEMPTS, MAX_GUEST_SUBMISSIONS, mergeBody } from "./guest";

const at = (m: number) => new Date(Date.UTC(2026, 11, 11, 10, m)).toISOString();

describe("guest store", () => {
  it("records a mistake, counts repeats and notes a later right answer", () => {
    let d = emptyGuest();
    d = addGuestAttempt(d, { itemKey: "q", answer: { choice: 0 }, correct: false, timeMs: 10, at: at(0), topic: "null" });
    d = addGuestAttempt(d, { itemKey: "q", answer: { choice: 2 }, correct: false, timeMs: 10, at: at(1), topic: "null" });
    expect(d.mistakes.q).toMatchObject({ wrongCount: 2, lastWrongAt: at(1), lastRightAt: null, resolved: false });
    d = addGuestAttempt(d, { itemKey: "q", answer: { choice: 1 }, correct: true, timeMs: 10, at: at(2), topic: "null" });
    expect(d.mistakes.q.lastRightAt).toBe(at(2));
    expect(d.attempts).toHaveLength(3);
  });

  it("does not create a mistake for a right first answer", () => {
    const d = addGuestAttempt(emptyGuest(), { itemKey: "q", answer: { choice: 1 }, correct: true, timeMs: 1, at: at(0), topic: "t" });
    expect(d.mistakes).toEqual({});
    expect(hasGuestData(d)).toBe(true);
  });

  it("caps stored attempts", () => {
    let d = emptyGuest();
    for (let i = 0; i < MAX_GUEST_ATTEMPTS + 5; i++) {
      d = addGuestAttempt(d, { itemKey: `q${i}`, answer: { knew: true }, correct: true, timeMs: 1, at: at(0), topic: "t" });
    }
    expect(d.attempts).toHaveLength(MAX_GUEST_ATTEMPTS);
    expect(d.attempts[0].itemKey).toBe("q5");
  });

  it("sends attempts to merge without the client's verdict", () => {
    const d = addGuestAttempt(emptyGuest(), { itemKey: "q", answer: { choice: 0 }, correct: true, timeMs: 5, at: at(0), topic: "t" });
    const body = mergeBody({ ...d, lessons: { "db/basic/a": "completed" } });
    expect(body.attempts[0]).toEqual({ itemKey: "q", answer: { choice: 0 }, timeMs: 5, at: at(0) });
    expect(body.lessons).toEqual({ "db/basic/a": "completed" });
  });

  it("keeps problem submissions and hints, and sends them to merge without the local verdict", () => {
    let d = emptyGuest();
    const sub = (verdict: "accepted" | "wrong_answer", m: number) => ({
      problemKey: "dsa/basic/p",
      lang: "python",
      code: "print(1)",
      results: [{ test: 1, status: "ok" as const, sha256: "a".repeat(64), timeMs: 3 }],
      verdict,
      passed: verdict === "accepted" ? 1 : 0,
      total: 1,
      at: at(m),
    });
    d = addGuestSubmission(d, sub("wrong_answer", 0));
    d = addGuestSubmission(d, sub("accepted", 1));
    d = addGuestHint(addGuestHint(d, "dsa/basic/p", 2), "dsa/basic/p", 1);
    expect(hasGuestData(d)).toBe(true);
    expect(guestProblemStats(d)["dsa/basic/p"]).toEqual({ submissions: 2, solved: true, lastVerdict: "accepted", hints: 2 });
    const body = mergeBody(d);
    expect(body.submissions[0]).not.toHaveProperty("verdict");
    expect(body.hints).toEqual({ "dsa/basic/p": 2 });
    for (let i = 0; i < MAX_GUEST_SUBMISSIONS + 5; i++) d = addGuestSubmission(d, sub("wrong_answer", 2));
    expect(d.submissions).toHaveLength(MAX_GUEST_SUBMISSIONS);
  });
});
