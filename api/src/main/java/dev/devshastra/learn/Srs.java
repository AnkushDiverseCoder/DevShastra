package dev.devshastra.learn;

import java.time.Duration;
import java.time.Instant;

/**
 * SM-2 spaced repetition, as published by P. A. Wozniak (https://super-memory.com/english/ol/sm2.htm):
 * <ul>
 * <li>every card starts with an E-Factor of 2.5;</li>
 * <li>quality q is 0 to 5; below 3 the repetitions start again (interval 1 day) and the E-Factor is not changed;</li>
 * <li>otherwise EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)), never below 1.3, and the interval after the
 * n-th repetition is 1, then 6, then the previous interval × EF', rounded up.</li>
 * </ul>
 * The E-Factor is kept to 2 decimals so the web copy ({@code web/src/lib/learn/srs.ts}) gives the same numbers;
 * both pass {@code shared/srs-vectors.json}.
 */
public final class Srs {

    public static final double START_EASE = 2.5;
    public static final double MIN_EASE = 1.3;

    /** Quality for a practice answer: right 4, wrong 1. A flashcard may carry the learner's own grade. */
    public static final int RIGHT = 4;
    public static final int WRONG = 1;

    public record Card(double ease, int intervalDays, int reps, Instant dueAt) {
    }

    private Srs() {
    }

    public static Card next(Card card, int q, Instant now) {
        if (q < 0 || q > 5) {
            throw new IllegalArgumentException("quality must be 0 to 5");
        }
        double ease = card == null ? START_EASE : card.ease();
        int reps = card == null ? 0 : card.reps();
        int interval;
        if (q < 3) {
            reps = 0;
            interval = 1;
        } else {
            int d = 5 - q;
            ease = Math.max(MIN_EASE, Math.round((ease + (0.1 - d * (0.08 + d * 0.02))) * 100) / 100.0);
            reps++;
            interval = reps == 1 ? 1 : reps == 2 ? 6 : (int) Math.ceil(card.intervalDays() * ease);
        }
        return new Card(ease, interval, reps, now.plus(Duration.ofDays(interval)));
    }

    /** The quality an attempt gives: a flashcard grade when there is one (1 to 5), else right 4 or wrong 1. */
    public static int quality(boolean correct, Integer grade) {
        if (grade != null) {
            if (grade < 1 || grade > 5) {
                throw new dev.devshastra.common.ApiExceptions.BadRequest("grade must be 1 to 5.");
            }
            return grade;
        }
        return correct ? RIGHT : WRONG;
    }
}
