package dev.devshastra.learn;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Component;

import dev.devshastra.common.ApiExceptions;

/**
 * Limits graded submissions: at most {@link #MAX_SUBMISSIONS} per {@link #WINDOW} per client. Signed-in learners are
 * keyed by learner id; guests (POST .../check) by client address, which is best effort behind proxies. Grading is
 * cheap, but every submission also stores code, so this keeps a script from filling the database. Memory is bounded
 * the same way as LoginRateLimiter.
 */
@Component
public class SubmitRateLimiter {

    static final int MAX_SUBMISSIONS = 30;
    static final Duration WINDOW = Duration.ofMinutes(5);
    private static final int MAX_TRACKED_CLIENTS = 20_000;

    private record Window(int count, Instant start) {
    }

    private final ConcurrentHashMap<String, Window> windows = new ConcurrentHashMap<>();
    private final Clock clock;

    public SubmitRateLimiter() {
        this(Clock.systemUTC());
    }

    SubmitRateLimiter(Clock clock) {
        this.clock = clock;
    }

    /** Counts one submission for this client, or throws 429 when the window is full. */
    public void acquire(String client) {
        Instant now = clock.instant();
        if (windows.size() >= MAX_TRACKED_CLIENTS) {
            windows.values().removeIf(w -> expired(w, now));
        }
        Window w = windows.compute(client, (key, old) -> old == null || expired(old, now)
                ? new Window(1, now)
                : new Window(old.count() + 1, old.start()));
        if (w.count() > MAX_SUBMISSIONS) {
            long seconds = Math.max(1, Duration.between(now, w.start().plus(WINDOW)).toSeconds());
            throw new ApiExceptions.TooManyRequests("You have submitted " + MAX_SUBMISSIONS + " times in "
                    + WINDOW.toMinutes() + " minutes. Try again in " + duration(seconds) + ".");
        }
    }

    private static String duration(long seconds) {
        return seconds < 60 ? seconds + " seconds" : ((seconds + 59) / 60) + " minutes";
    }

    private static boolean expired(Window w, Instant now) {
        return !w.start().plus(WINDOW).isAfter(now);
    }
}
