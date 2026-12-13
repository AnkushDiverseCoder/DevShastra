package dev.devshastra.learn;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.devshastra.common.ApiExceptions;
import dev.devshastra.learn.LearnerStore.AttemptRow;
import dev.devshastra.learn.LearnerStore.MistakeRow;
import dev.devshastra.learn.LearnerStore.NoteRow;
import dev.devshastra.learn.TrackDtos.ItemWithLocation;
import dev.devshastra.security.PasskeyService;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** The signed-in learner's own data. {@link LearnerSessionFilter} guarantees the learner id. */
@RestController
@RequestMapping("/api/me")
public class MeController {

    static final int MAX_MERGE_ATTEMPTS = 2_000;
    static final Set<String> STATUSES = Set.of("in_progress", "completed");

    public record Profile(String id, String displayName, Instant createdAt, List<String> signInMethods) {
    }

    public record ItemStat(int tries, boolean lastCorrect) {
    }

    public record State(Profile profile, Map<String, String> progress, List<String> bookmarks, List<String> noteKeys,
            Map<String, ItemStat> items, int openMistakes, Map<String, LearnerStore.ProblemStat> problems,
            Map<String, LearnerStore.CheckpointStat> checkpoints, int revisionDue) {
    }

    public record RevisionCard(String itemKey, int intervalDays, int reps, Instant dueAt, int lastQuality,
            ItemWithLocation item) {
    }

    public record Revision(int due, int total, Instant nextDueAt, List<RevisionCard> cards) {
    }

    static final int REVISION_BATCH = 50;

    public record CheckpointRequest(String track, String level, JsonNode answers, Integer timeMs) {
    }

    /** skipped: the level was locked when the checkpoint was taken (the learner tested out). */
    public record CheckpointAnswer(Checkpoints.Result result, boolean skipped) {
    }

    static final int MAX_MERGE_CHECKPOINTS = 50;

    static final int MAX_CODE = 64 * 1024;
    static final int MAX_MERGE_SUBMISSIONS = 200;

    public record SubmissionRequest(String problemKey, String lang, String code,
            List<ProblemGrading.RunResult> results) {
    }

    public record HintRequest(String problemKey, int hint) {
    }

    public record AttemptResult(boolean correct, String itemKey) {
    }

    public record MistakeView(String itemKey, String topic, int wrongCount, Instant firstWrongAt, Instant lastWrongAt,
            Instant lastRightAt, String note, Instant resolvedAt, ItemWithLocation item) {
    }

    public record MergeResult(int lessons, int bookmarks, int notes, int attempts, int skipped, int submissions,
            int checkpoints) {
    }

    private final LearnerStore learners;
    private final TrackStore tracks;
    private final PasskeyService passkeys;
    private final LearnerSessions sessions;
    private final TransactionTemplate tx;
    private final JsonMapper json;
    private final SubmitRateLimiter submitLimiter;
    private final Checkpoints checkpoints;
    private final MockStore mocks;

    public MeController(LearnerStore learners, TrackStore tracks, PasskeyService passkeys, LearnerSessions sessions,
            TransactionTemplate tx, JsonMapper json, SubmitRateLimiter submitLimiter, Checkpoints checkpoints, MockStore mocks) {
        this.learners = learners;
        this.tracks = tracks;
        this.passkeys = passkeys;
        this.sessions = sessions;
        this.tx = tx;
        this.json = json;
        this.submitLimiter = submitLimiter;
        this.checkpoints = checkpoints;
        this.mocks = mocks;
    }

    // ---- Profile ----

    @GetMapping
    State state(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id) {
        Map<String, ItemStat> items = new LinkedHashMap<>();
        learners.itemStats(id).forEach((k, v) -> items.put(k, new ItemStat(v[0], v[1] == 1)));
        return new State(profile(id), learners.progress(id), learners.bookmarks(id),
                learners.notes(id).stream().map(NoteRow::lessonKey).toList(), items, learners.openMistakeCount(id),
                learners.problemStats(id), learners.checkpointStats(id), learners.revisionCounts(id, Instant.now()).due());
    }

    // ---- Study plan ----

    static final int MAX_PLAN_CHARS = 300_000;
    static final int MAX_PLAN_DAYS = 366;

    /** The learner's plan as stored, or 204 when there is none. */
    @GetMapping(path = "/plan", produces = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<String> plan(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id) {
        return learners.plan(id).map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }

    @PutMapping("/plan")
    ResponseEntity<Void> savePlan(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id, @RequestBody JsonNode body) {
        learners.savePlan(id, checkPlan(body));
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/plan")
    ResponseEntity<Void> deletePlan(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id) {
        learners.deletePlan(id);
        return ResponseEntity.noContent().build();
    }

    /** The plan is the learner's own data, made in the browser; the API checks its shape and size only. */
    String checkPlan(JsonNode p) {
        if (p == null || !p.isObject() || p.path("version").asInt(0) != 1 || !p.path("days").isArray()
                || !p.path("leftover").isArray() || !p.path("settings").isObject()) {
            throw new ApiExceptions.BadRequest("A plan needs version 1, settings, days and leftover.");
        }
        if (p.get("days").size() > MAX_PLAN_DAYS) {
            throw new ApiExceptions.BadRequest("A plan can cover at most " + MAX_PLAN_DAYS + " days.");
        }
        String text = json.writeValueAsString(p);
        if (text.length() > MAX_PLAN_CHARS) {
            throw new ApiExceptions.BadRequest("This plan is too large to save.");
        }
        return text;
    }

    // ---- Revision ----

    /** Cards due now (up to 50, oldest first), with their items. Cards whose item no longer exists are left out. */
    @GetMapping("/revision")
    Revision revision(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id) {
        Instant now = Instant.now();
        List<LearnerStore.CardRow> rows = learners.dueCards(id, now, REVISION_BATCH);
        Map<String, ItemWithLocation> items = new HashMap<>();
        tracks.findItems(rows.stream().map(LearnerStore.CardRow::itemKey).toList()).forEach(i -> items.put(i.item().id(), i));
        List<RevisionCard> cards = rows.stream().filter(r -> items.containsKey(r.itemKey()))
                .map(r -> new RevisionCard(r.itemKey(), r.intervalDays(), r.reps(), r.dueAt(), r.lastQuality(),
                        items.get(r.itemKey())))
                .toList();
        LearnerStore.RevisionCounts c = learners.revisionCounts(id, now);
        return new Revision(c.due(), c.total(), c.nextDueAt(), cards);
    }

    // ---- Checkpoints ----

    /** Grades a checkpoint on the server and records it. Taking a locked level's checkpoint is allowed (testing out). */
    @PostMapping("/checkpoints")
    CheckpointAnswer checkpoint(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id,
            @RequestBody CheckpointRequest body) {
        submitLimiter.acquire("learner:" + id);
        String track = body.track() == null ? "" : body.track();
        String level = body.level() == null ? "" : body.level();
        boolean skipped = !checkpoints.unlocked(id, track, level);
        Checkpoints.Result result = checkpoints.grade(track, level, body.answers());
        learners.recordCheckpoint(id, track, level, result, skipped, json.writeValueAsString(body.answers()),
                body.timeMs() == null || body.timeMs() < 0 || body.timeMs() > 86_400_000 ? null : body.timeMs(), Instant.now());
        return new CheckpointAnswer(result, skipped);
    }

    // ---- Problems ----

    /** Grades the outputs the browser produced on every test and records the submission. */
    @PostMapping("/submissions")
    ProblemGrading.Result submit(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id,
            @RequestBody SubmissionRequest body) {
        submitLimiter.acquire("learner:" + id);
        Problem problem = tracks.findProblem(body.problemKey() == null ? "" : body.problemKey())
                .orElseThrow(() -> ApiExceptions.notFound("Problem"));
        checkpoints.requireUnlocked(id, problem.track(), problem.level());
        String code = checkCode(problem, body.lang(), body.code());
        ProblemGrading.Result result = ProblemGrading.grade(tracks.testsWithExpected(problem.key()), body.results());
        learners.recordSubmission(id, problem.key(), body.lang(), result, code, Instant.now());
        return result;
    }

    /** Records that a hint was opened (1 to 3). Opening hint 3 implies 1 and 2. */
    @PostMapping("/hints")
    ResponseEntity<Void> hint(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id, @RequestBody HintRequest body) {
        if (body.hint() < 1 || body.hint() > 3) {
            throw new ApiExceptions.BadRequest("hint must be 1, 2 or 3.");
        }
        if (!tracks.problemExists(body.problemKey() == null ? "" : body.problemKey())) {
            throw ApiExceptions.notFound("Problem");
        }
        learners.useHint(id, body.problemKey(), body.hint());
        return ResponseEntity.noContent().build();
    }

    static String checkCode(Problem problem, String lang, String code) {
        if (lang == null || !problem.languages().contains(lang)) {
            throw new ApiExceptions.BadRequest("lang must be one of " + String.join(", ", problem.languages()) + ".");
        }
        if (code == null || code.isBlank()) {
            throw new ApiExceptions.BadRequest("code is required.");
        }
        if (code.length() > MAX_CODE) {
            throw new ApiExceptions.BadRequest("Code is limited to 64 KB.");
        }
        return code;
    }

    /** Body: {"displayName": "..."} */
    @PatchMapping
    Profile rename(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id, @RequestBody JsonNode body) {
        learners.rename(id, LearnerAuthController.displayName(body.path("displayName").asString("")));
        return profile(id);
    }

    /** Deletes the account and every row about the learner, including their passkeys. */
    @DeleteMapping
    ResponseEntity<Void> delete(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id) {
        tx.executeWithoutResult(s -> {
            learners.passkeySubjects(id).forEach(passkeys::deleteUser);
            learners.delete(id);
        });
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, sessions.clearSession().toString()).build();
    }

    // ---- Lessons ----

    /** Body: {"lessonKey": "track/level/slug", "status": "in_progress" | "completed" | null} */
    @PutMapping("/progress")
    Map<String, String> setProgress(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id, @RequestBody JsonNode body) {
        String key = lessonKey(body);
        String status = body.path("status").isNull() || body.path("status").isMissingNode() ? null
                : body.path("status").asString("");
        if (status != null && !STATUSES.contains(status)) {
            throw new ApiExceptions.BadRequest("status must be in_progress, completed or null.");
        }
        tracks.lessonLocation(key).ifPresent(loc -> checkpoints.requireUnlocked(id, loc[0], loc[1]));
        learners.setProgress(id, key, status);
        return learners.progress(id);
    }

    /** Body: {"lessonKey": "...", "on": true} */
    @PutMapping("/bookmarks")
    List<String> setBookmark(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id, @RequestBody JsonNode body) {
        learners.setBookmark(id, lessonKey(body), body.path("on").asBoolean(true));
        return learners.bookmarks(id);
    }

    @GetMapping("/notes")
    List<NoteRow> notes(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id,
            @RequestParam(required = false) String lesson) {
        if (lesson != null) {
            return learners.note(id, lesson).map(List::of).orElse(List.of());
        }
        return learners.notes(id);
    }

    /** Body: {"lessonKey": "...", "body": "..."}; an empty body deletes the note. */
    @PutMapping("/notes")
    ResponseEntity<Void> setNote(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id, @RequestBody JsonNode body) {
        String text = body.path("body").asString("");
        if (text.length() > 5000) {
            throw new ApiExceptions.BadRequest("A note can be at most 5000 characters.");
        }
        learners.setNote(id, lessonKey(body), text.strip());
        return ResponseEntity.noContent().build();
    }

    // ---- Practice ----

    /** Body: {"itemKey": "...", "answer": {...}, "timeMs": 4200}. The server grades it. */
    @PostMapping("/attempts")
    AttemptResult attempt(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id, @RequestBody JsonNode body) {
        String key = body.path("itemKey").asString("");
        PracticeItem item = tracks.findItem(key).orElseThrow(() -> ApiExceptions.notFound("Practice item"));
        tracks.itemLocation(key).ifPresent(loc -> checkpoints.requireUnlocked(id, loc[0], loc[1]));
        JsonNode answer = body.get("answer");
        boolean correct = Grading.isCorrect(item, answer);
        Integer grade = flashcardGrade(item, correct, body.get("grade"));
        Instant now = Instant.now();
        learners.recordAttempt(id, key, correct, json.writeValueAsString(answer), timeMs(body.get("timeMs")),
                now, item.mistakeTopic());
        learners.review(id, key, Srs.quality(correct, grade), item.itemType() == ItemType.FLASHCARD || !correct, now);
        return new AttemptResult(correct, key);
    }

    @GetMapping("/mistakes")
    List<MistakeView> mistakes(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id,
            @RequestParam(defaultValue = "true") boolean open) {
        List<MistakeRow> rows = learners.mistakes(id, open);
        Map<String, ItemWithLocation> items = new HashMap<>();
        tracks.findItems(rows.stream().map(MistakeRow::itemKey).toList()).forEach(i -> items.put(i.item().id(), i));
        return rows.stream().map(m -> new MistakeView(m.itemKey(), m.topic(), m.wrongCount(), m.firstWrongAt(),
                m.lastWrongAt(), m.lastRightAt(), m.note(), m.resolvedAt(), items.get(m.itemKey()))).toList();
    }

    /** Body: {"itemKey": "...", "note": "...", "resolved": true}. Fields left out are unchanged. */
    @PatchMapping("/mistakes")
    ResponseEntity<Void> updateMistake(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id,
            @RequestBody JsonNode body) {
        String key = body.path("itemKey").asString("");
        String note = body.has("note") ? body.path("note").asString("") : null;
        if (note != null && note.length() > 2000) {
            throw new ApiExceptions.BadRequest("A mistake note can be at most 2000 characters.");
        }
        Boolean resolved = body.has("resolved") ? body.path("resolved").asBoolean() : null;
        if (!learners.updateMistake(id, key, note == null ? null : note.strip(), resolved)) {
            throw ApiExceptions.notFound("Mistake");
        }
        return ResponseEntity.noContent().build();
    }

    // ---- Guest merge ----

    /**
     * Body: {"lessons": {"key": "completed"}, "bookmarks": ["key"], "notes": {"key": "text"},
     * "attempts": [{"itemKey": "...", "answer": {...}, "timeMs": 1200, "at": "2026-12-11T10:00:00Z"}]}.
     * Attempts are re-graded here. Unknown lessons or items are skipped, not fatal.
     */
    @PostMapping("/merge")
    MergeResult merge(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id, @RequestBody JsonNode body) {
        submitLimiter.acquire("learner:" + id); // a merge re-grades and stores up to MAX_MERGE_SUBMISSIONS
        JsonNode attempts = body.path("attempts");
        if (attempts.isArray() && attempts.size() > MAX_MERGE_ATTEMPTS) {
            throw new ApiExceptions.BadRequest("At most " + MAX_MERGE_ATTEMPTS + " attempts can be merged.");
        }
        JsonNode submissions = body.path("submissions");
        if (submissions.isArray() && submissions.size() > MAX_MERGE_SUBMISSIONS) {
            throw new ApiExceptions.BadRequest("At most " + MAX_MERGE_SUBMISSIONS + " submissions can be merged.");
        }
        JsonNode cps = body.path("checkpoints");
        if (cps.isArray() && cps.size() > MAX_MERGE_CHECKPOINTS) {
            throw new ApiExceptions.BadRequest("At most " + MAX_MERGE_CHECKPOINTS + " checkpoints can be merged.");
        }
        // A guest plan is kept only when the account has none; a broken one is dropped, not an error.
        String guestPlan = null;
        if (body.path("plan").isObject()) {
            try {
                guestPlan = checkPlan(body.get("plan"));
            } catch (ApiExceptions.BadRequest ex) {
                guestPlan = null;
            }
        }
        String planJson = guestPlan;
        int[] counts = new int[7];
        tx.executeWithoutResult(s -> {
            if (planJson != null && learners.plan(id).isEmpty()) {
                learners.savePlan(id, planJson);
            }
            // Checkpoints first: guest history is kept even for levels that are locked for this account.
            for (JsonNode c : cps) {
                String track = c.path("track").asString("");
                String level = c.path("level").asString("");
                Instant at = parseInstant(c.path("at").asString(""));
                if (at == null || tracks.checkpoint(track, level).isEmpty()) {
                    counts[4]++;
                    continue;
                }
                try {
                    boolean skipped = !checkpoints.unlocked(id, track, level);
                    Checkpoints.Result r = checkpoints.grade(track, level, c.get("answers"));
                    learners.recordCheckpoint(id, track, level, r, skipped, json.writeValueAsString(c.get("answers")),
                            timeMs(c.get("timeMs")), at);
                    counts[6]++;
                } catch (ApiExceptions.BadRequest ex) {
                    counts[4]++;
                }
            }
            for (Map.Entry<String, JsonNode> e : body.path("lessons").properties()) {
                String status = e.getValue().asString("");
                if (STATUSES.contains(status) && tracks.lessonExists(e.getKey())) {
                    learners.mergeProgress(id, e.getKey(), status);
                    counts[0]++;
                } else {
                    counts[4]++;
                }
            }
            for (JsonNode k : body.path("bookmarks")) {
                if (tracks.lessonExists(k.asString(""))) {
                    learners.setBookmark(id, k.asString(), true);
                    counts[1]++;
                } else {
                    counts[4]++;
                }
            }
            for (Map.Entry<String, JsonNode> e : body.path("notes").properties()) {
                String text = e.getValue().asString("").strip();
                if (!text.isEmpty() && text.length() <= 5000 && tracks.lessonExists(e.getKey())
                        && learners.note(id, e.getKey()).isEmpty()) {
                    learners.setNote(id, e.getKey(), text);
                    counts[2]++;
                } else {
                    counts[4]++;
                }
            }
            List<JsonNode> sorted = new ArrayList<>();
            attempts.forEach(sorted::add);
            // Oldest first: revision cards replay the answers in the order they were given (ISO-8601 sorts as text).
            sorted.sort(java.util.Comparator.comparing((JsonNode a) -> a.path("at").asString("")));
            for (JsonNode a : sorted) {
                PracticeItem item = tracks.findItem(a.path("itemKey").asString("")).orElse(null);
                Instant at = parseInstant(a.path("at").asString(""));
                if (item == null || at == null) {
                    counts[4]++;
                    continue;
                }
                boolean correct;
                try {
                    correct = Grading.isCorrect(item, a.get("answer"));
                } catch (ApiExceptions.BadRequest ex) {
                    counts[4]++;
                    continue;
                }
                Integer grade;
                try {
                    grade = flashcardGrade(item, correct, a.get("grade"));
                } catch (ApiExceptions.BadRequest ex) {
                    grade = null;
                }
                learners.recordAttempt(id, item.id(), correct, json.writeValueAsString(a.get("answer")),
                        timeMs(a.get("timeMs")), at, item.mistakeTopic());
                learners.review(id, item.id(), Srs.quality(correct, grade),
                        item.itemType() == ItemType.FLASHCARD || !correct, at);
                counts[3]++;
            }
            for (JsonNode sub : submissions) {
                Problem problem = tracks.findProblem(sub.path("problemKey").asString("")).orElse(null);
                Instant at = parseInstant(sub.path("at").asString(""));
                if (problem == null || at == null) {
                    counts[4]++;
                    continue;
                }
                try {
                    SubmissionRequest r = json.treeToValue(sub, SubmissionRequest.class);
                    String code = checkCode(problem, r.lang(), r.code());
                    ProblemGrading.Result result = ProblemGrading.grade(tracks.testsWithExpected(problem.key()),
                            r.results());
                    learners.recordSubmission(id, problem.key(), r.lang(), result, code, at);
                    counts[5]++;
                } catch (ApiExceptions.BadRequest | tools.jackson.core.JacksonException ex) {
                    counts[4]++;
                }
            }
            for (Map.Entry<String, JsonNode> e : body.path("hints").properties()) {
                int n = e.getValue().asInt(0);
                if (n >= 1 && n <= 3 && tracks.problemExists(e.getKey())) {
                    for (int h = 1; h <= n; h++) {
                        learners.useHint(id, e.getKey(), h);
                    }
                } else {
                    counts[4]++;
                }
            }
        });
        return new MergeResult(counts[0], counts[1], counts[2], counts[3], counts[4], counts[5], counts[6]);
    }

    // ---- Export ----

    @GetMapping(path = "/export", produces = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<Map<String, Object>> export(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("app", "devshastra");
        out.put("version", 1);
        out.put("exportedAt", Instant.now());
        out.put("profile", profile(id));
        out.put("progress", learners.progress(id));
        out.put("bookmarks", learners.bookmarks(id));
        out.put("notes", learners.notes(id));
        out.put("mistakes", learners.mistakes(id, false));
        List<Map<String, Object>> attempts = new ArrayList<>();
        for (AttemptRow a : learners.attempts(id, 100_000)) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("itemKey", a.itemKey());
            m.put("correct", a.correct());
            m.put("answer", json.readTree(a.answerJson()));
            m.put("timeMs", a.timeMs());
            m.put("at", a.createdAt());
            attempts.add(m);
        }
        out.put("attempts", attempts);
        out.put("problems", learners.problemStats(id));
        out.put("submissions", learners.submissions(id, 100_000));
        out.put("checkpoints", learners.checkpointStats(id));
        out.put("plan", learners.plan(id).map(json::readTree).orElse(null));
        List<Map<String, Object>> mockAttempts = new ArrayList<>();
        for (MockStore.Attempt a : mocks.allAttempts(id)) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("mock", a.slug());
            m.put("title", a.title());
            m.put("startedAt", a.startedAt());
            m.put("submittedAt", a.submittedAt());
            m.put("autoSubmitted", a.autoSubmitted());
            m.put("late", a.late());
            m.put("score", a.score());
            m.put("maxScore", a.maxScore());
            m.put("answers", a.submission() == null ? null : json.readTree(a.submission()));
            mockAttempts.add(m);
        }
        out.put("mockAttempts", mockAttempts);
        out.put("revisionCards", learners.dueCards(id, Instant.parse("9999-12-31T00:00:00Z"), 100_000));
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION,
                ContentDisposition.attachment().filename("devshastra-progress.json").build().toString()).body(out);
    }

    /** CSV of one part: attempts, progress, mistakes, submissions or mocks. */
    @GetMapping(path = "/export.csv")
    ResponseEntity<byte[]> exportCsv(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id,
            @RequestParam(defaultValue = "attempts") String part) {
        StringBuilder csv = new StringBuilder();
        switch (part) {
            case "attempts" -> {
                csv.append("item_key,correct,time_ms,at\n");
                for (AttemptRow a : learners.attempts(id, 100_000)) {
                    csv.append(cell(a.itemKey())).append(',').append(a.correct()).append(',')
                            .append(a.timeMs() == null ? "" : a.timeMs()).append(',').append(a.createdAt()).append('\n');
                }
            }
            case "progress" -> {
                csv.append("lesson_key,status\n");
                learners.progress(id).forEach((k, v) -> csv.append(cell(k)).append(',').append(v).append('\n'));
            }
            case "mistakes" -> {
                csv.append("item_key,topic,wrong_count,first_wrong_at,last_wrong_at,last_right_at,resolved_at,note\n");
                for (MistakeRow m : learners.mistakes(id, false)) {
                    csv.append(cell(m.itemKey())).append(',').append(cell(m.topic())).append(',').append(m.wrongCount())
                            .append(',').append(m.firstWrongAt()).append(',').append(m.lastWrongAt()).append(',')
                            .append(m.lastRightAt() == null ? "" : m.lastRightAt()).append(',')
                            .append(m.resolvedAt() == null ? "" : m.resolvedAt()).append(',').append(cell(m.note()))
                            .append('\n');
                }
            }
            case "submissions" -> {
                csv.append("problem_key,lang,verdict,passed,total,time_ms,at\n");
                for (LearnerStore.SubmissionRow r : learners.submissions(id, 100_000)) {
                    csv.append(cell(r.problemKey())).append(',').append(r.lang()).append(',').append(r.verdict())
                            .append(',').append(r.passed()).append(',').append(r.total()).append(',')
                            .append(r.timeMs() == null ? "" : r.timeMs()).append(',').append(r.createdAt()).append('\n');
                }
            }
            case "mocks" -> {
                csv.append("mock,title,started_at,submitted_at,auto_submitted,late,score,max_score\n");
                for (MockStore.Attempt a : mocks.allAttempts(id)) {
                    csv.append(cell(a.slug())).append(',').append(cell(a.title())).append(',').append(a.startedAt())
                            .append(',').append(a.submittedAt() == null ? "" : a.submittedAt()).append(',')
                            .append(a.autoSubmitted()).append(',').append(a.late()).append(',')
                            .append(a.score() == null ? "" : a.score()).append(',')
                            .append(a.maxScore() == null ? "" : a.maxScore()).append('\n');
                }
            }
            default -> throw new ApiExceptions.BadRequest(
                    "part must be attempts, progress, mistakes, submissions or mocks.");
        }
        return ResponseEntity.ok().contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename("devshastra-" + part + ".csv").build().toString())
                .body(csv.toString().getBytes(StandardCharsets.UTF_8));
    }

    // ---- Helpers ----

    private Profile profile(UUID id) {
        LearnerStore.Learner l = learners.find(id).orElseThrow(() -> ApiExceptions.notFound("Learner"));
        return new Profile(l.id().toString(), l.displayName(), l.createdAt(),
                learners.identities(id).stream().map(LearnerStore.Identity::provider).toList());
    }

    private String lessonKey(JsonNode body) {
        String key = body.path("lessonKey").asString("");
        if (!tracks.lessonExists(key)) {
            throw ApiExceptions.notFound("Lesson");
        }
        return key;
    }

    /**
     * A flashcard may carry the learner's SM-2 grade (1 to 5) from the revision page. It must agree with
     * "knew": 3 or more means known. Other item types take no grade.
     */
    static Integer flashcardGrade(PracticeItem item, boolean correct, JsonNode grade) {
        if (grade == null || grade.isNull() || grade.isMissingNode()) {
            return null;
        }
        if (item.itemType() != ItemType.FLASHCARD || !grade.isInt() || grade.intValue() < 1 || grade.intValue() > 5
                || (grade.intValue() >= 3) != correct) {
            throw new ApiExceptions.BadRequest("grade is 1 to 5, for flashcards only, and 3 or more means you knew it.");
        }
        return grade.intValue();
    }

    private static Integer timeMs(JsonNode n) {
        if (n == null || !n.isNumber()) {
            return null;
        }
        long v = n.longValue();
        return v < 0 || v > 86_400_000 ? null : (int) v;
    }

    private static Instant parseInstant(String s) {
        try {
            Instant at = Instant.parse(s);
            return at.isAfter(Instant.now().plusSeconds(300)) ? null : at;
        } catch (RuntimeException e) {
            return null;
        }
    }

    /** CSV cell, quoted when needed. Cells starting with = + - @ are prefixed with ' so spreadsheets do not run them. */
    static String cell(String v) {
        if (v == null) {
            return "";
        }
        String s = v;
        if (!s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0) {
            s = "'" + s;
        }
        if (s.contains(",") || s.contains("\"") || s.contains("\n") || s.contains("\r")) {
            s = "\"" + s.replace("\"", "\"\"") + "\"";
        }
        return s;
    }
}
