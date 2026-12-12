package dev.devshastra.learn;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

import dev.devshastra.common.ApiExceptions;

class SubmitRateLimiterTest {

    /** A clock the test moves by hand. */
    private static final class TestClock extends Clock {
        Instant now = Instant.parse("2026-12-12T10:00:00Z");

        @Override
        public Instant instant() {
            return now;
        }

        @Override
        public ZoneOffset getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }
    }

    @Test
    void allowsAWindowFullThenRefusesUntilItEnds() {
        TestClock clock = new TestClock();
        SubmitRateLimiter limiter = new SubmitRateLimiter(clock);
        for (int i = 0; i < SubmitRateLimiter.MAX_SUBMISSIONS; i++) {
            limiter.acquire("learner:a");
        }
        assertThatThrownBy(() -> limiter.acquire("learner:a"))
                .isInstanceOf(ApiExceptions.TooManyRequests.class)
                .hasMessageContaining("Try again in 5 minutes");
        assertThatCode(() -> limiter.acquire("learner:b")).doesNotThrowAnyException();

        clock.now = clock.now.plus(SubmitRateLimiter.WINDOW).minusSeconds(20);
        assertThatThrownBy(() -> limiter.acquire("learner:a")).hasMessageContaining("Try again in 20 seconds");
        clock.now = clock.now.plus(Duration.ofSeconds(20));
        assertThatCode(() -> limiter.acquire("learner:a")).doesNotThrowAnyException();
    }
}
