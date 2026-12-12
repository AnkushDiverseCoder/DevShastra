package dev.devshastra.common;

import java.util.List;

/** Exceptions that map to clear HTTP problems in {@link GlobalExceptionHandler}. */
public final class ApiExceptions {

    private ApiExceptions() {
    }

    /** 404: the requested thing does not exist (or is not visible). */
    public static class NotFound extends RuntimeException {
        public NotFound(String message) {
            super(message);
        }
    }

    /** 409: a conflicting change (duplicate slug, stale version, wrong state). */
    public static class Conflict extends RuntimeException {
        public Conflict(String message) {
            super(message);
        }
    }

    /** 422: the content breaks a quality rule. Carries every problem found, not just the first. */
    public static class QualityRuleViolation extends RuntimeException {
        private final List<String> issues;

        public QualityRuleViolation(String message, List<String> issues) {
            super(message);
            this.issues = List.copyOf(issues);
        }

        public List<String> issues() {
            return issues;
        }
    }

    /** 400: a request that cannot be processed (bad upload, bad parameter). */
    public static class BadRequest extends RuntimeException {
        public BadRequest(String message) {
            super(message);
        }
    }

    /** 429: too many attempts. */
    /** 403: a signed-in learner tried to use a level that is still locked behind a checkpoint. */
    public static class Locked extends RuntimeException {
        public Locked(String message) {
            super(message);
        }
    }

    public static class TooManyRequests extends RuntimeException {
        public TooManyRequests(String message) {
            super(message);
        }
    }

    public static NotFound notFound(String what) {
        return new NotFound(what + " not found");
    }
}
