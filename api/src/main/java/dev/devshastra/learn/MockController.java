package dev.devshastra.learn;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.devshastra.common.ApiExceptions;
import jakarta.servlet.http.HttpServletRequest;
import tools.jackson.databind.json.JsonMapper;

/**
 * Mock tests. Public: the list, a mock without its answers, the composer and guest grading (nothing stored).
 * Signed in: start an attempt (the server keeps the start time), submit it, and read past reviews.
 */
@RestController
public class MockController {

    public record Started(long attemptId, Instant startedAt, Instant endsAt) {
    }

    public record AttemptSummary(long id, String slug, String title, Instant startedAt, Instant submittedAt,
            boolean autoSubmitted, boolean late, Double score, Double maxScore) {
    }

    private final Mocks mocks;
    private final MockStore store;
    private final SubmitRateLimiter limiter;
    private final JsonMapper json;

    public MockController(Mocks mocks, MockStore store, SubmitRateLimiter limiter, JsonMapper json) {
        this.mocks = mocks;
        this.store = store;
        this.limiter = limiter;
        this.json = json;
    }

    @GetMapping("/api/learn/mocks")
    List<Mock.Summary> list() {
        return mocks.list();
    }

    @GetMapping("/api/learn/mocks/{slug}")
    Mock.View view(@PathVariable String slug) {
        return mocks.view(slug);
    }

    @PostMapping("/api/learn/mocks/compose")
    Mocks.Composed compose(@RequestBody Mocks.ComposeSpec spec) {
        return mocks.compose(spec);
    }

    /** Grades a guest's mock. Nothing is stored; the browser keeps the review. */
    @PostMapping("/api/learn/mocks/{slug}/grade")
    Mock.Review grade(@PathVariable String slug, @RequestBody Mock.Submission body, HttpServletRequest http) {
        limiter.acquire("ip:" + http.getRemoteAddr());
        return mocks.grade(mocks.definition(slug), body, null, null);
    }

    @GetMapping("/api/learn/speed-targets")
    List<Mock.SpeedTarget> speedTargets() {
        return store.speedTargets();
    }

    /**
     * A speed drill: up to {@code count} random graded items on one topic, with answers (like a practice set),
     * so the browser can give instant feedback. Attempts are recorded as usual, with their time.
     */
    @GetMapping("/api/learn/speed/drill")
    ResponseEntity<Drill> drill(@RequestParam String topic, @RequestParam(defaultValue = "10") int count) {
        if (count < 1 || count > 30) {
            throw new ApiExceptions.BadRequest("count must be between 1 and 30.");
        }
        List<PracticeItem> pool = new ArrayList<>(store.topicPool(topic));
        if (pool.isEmpty()) {
            throw ApiExceptions.notFound("Topic");
        }
        Collections.shuffle(pool);
        int target = store.speedTargets().stream().filter(t -> t.topic().equals(topic)).mapToInt(Mock.SpeedTarget::seconds)
                .findFirst().orElse(60);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new Drill(topic, target, pool.subList(0, Math.min(count, pool.size()))));
    }

    public record Drill(String topic, int targetSeconds, List<PracticeItem> items) {
    }

    // ---- Signed in ----

    @PostMapping("/api/me/mocks/{slug}/start")
    Started start(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id, @PathVariable String slug) {
        Mock.Definition d = mocks.definition(slug);
        Instant now = Instant.now();
        long attempt = store.start(id, d.slug(), d.title(), now);
        return new Started(attempt, now, now.plus(Duration.ofMinutes(d.minutes())));
    }

    @PostMapping("/api/me/mocks/attempts/{attemptId}/submit")
    Mock.Review submit(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id, @PathVariable long attemptId,
            @RequestBody Mock.Submission body) {
        limiter.acquire("learner:" + id);
        MockStore.Attempt a = store.attempt(id, attemptId).orElseThrow(() -> ApiExceptions.notFound("Attempt"));
        if (a.submittedAt() != null) {
            throw new ApiExceptions.Conflict("This attempt was already submitted.");
        }
        Instant now = Instant.now();
        Mock.Definition d = mocks.definition(a.slug());
        Mock.Review review = mocks.grade(d, body, Duration.between(a.startedAt(), now).toMillis(), attemptId);
        store.submit(attemptId, review, json.writeValueAsString(body), now);
        return review;
    }

    @GetMapping("/api/me/mocks/attempts")
    List<AttemptSummary> attempts(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id) {
        return store.attempts(id).stream().map(a -> new AttemptSummary(a.id(), a.slug(), a.title(), a.startedAt(),
                a.submittedAt(), a.autoSubmitted(), a.late(), a.score(), a.maxScore())).toList();
    }

    /** A past review, graded again from the stored answers (so it shows today's explanations). */
    @GetMapping("/api/me/mocks/attempts/{attemptId}")
    ResponseEntity<Mock.Review> review(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id,
            @PathVariable long attemptId) {
        MockStore.Attempt a = store.attempt(id, attemptId).orElseThrow(() -> ApiExceptions.notFound("Attempt"));
        if (a.submittedAt() == null) {
            throw new ApiExceptions.NotFound("This attempt has not been submitted.");
        }
        Mock.Submission sub = json.readValue(a.submission(), Mock.Submission.class);
        Mock.Review r = mocks.grade(mocks.definition(a.slug()), sub,
                Duration.between(a.startedAt(), a.submittedAt()).toMillis(), a.id());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(r);
    }
}
