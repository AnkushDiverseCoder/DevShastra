package dev.devshastra.security;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Component;

import dev.devshastra.common.ApiExceptions;

/**
 * Blocks a client after too many failed logins in a time window. Memory is bounded: once the
 * table is large, expired entries are purged before new ones are added.
 */
@Component
public class LoginRateLimiter {

    static final int MAX_FAILURES = 5;
    static final Duration WINDOW = Duration.ofMinutes(15);
    private static final int MAX_TRACKED_CLIENTS = 10_000;

    private record Attempts(int failures, Instant windowStart) {
    }

    private final ConcurrentHashMap<String, Attempts> attempts = new ConcurrentHashMap<>();
    private final Clock clock;

    public LoginRateLimiter() {
        this(Clock.systemUTC());
    }

    LoginRateLimiter(Clock clock) {
        this.clock = clock;
    }

    public void checkAllowed(String client) {
        Attempts a = attempts.get(client);
        if (a != null && !expired(a) && a.failures() >= MAX_FAILURES) {
            throw new ApiExceptions.TooManyRequests("Too many failed logins. Try again in 15 minutes.");
        }
    }

    public void recordFailure(String client) {
        if (attempts.size() >= MAX_TRACKED_CLIENTS) {
            attempts.values().removeIf(this::expired);
        }
        attempts.compute(client, (key, a) -> a == null || expired(a)
                ? new Attempts(1, clock.instant())
                : new Attempts(a.failures() + 1, a.windowStart()));
    }

    public void reset(String client) {
        attempts.remove(client);
    }

    private boolean expired(Attempts a) {
        return a.windowStart().plus(WINDOW).isBefore(clock.instant());
    }
}
