package dev.devshastra.learn;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

import org.springframework.stereotype.Component;

import dev.devshastra.common.ApiExceptions;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Mock tests: content mocks and composed ones, their answer-free views, and grading with negative marking.
 *
 * <p>A composed mock has no row: its id is {@code c-} plus the base64url JSON of its {@link ComposeSpec}, seed
 * included. The same id always picks the same questions, so grading re-derives the mock from the id alone.
 */
@Component
public class Mocks {

    public static final String COMPOSED_PREFIX = "c-";
    /** Submissions this long after the limit (network, slow devices) still count as on time. */
    static final long GRACE_MS = 120_000;
    static final int MAX_ID = 2000;

    public record ComposeSection(String title, String track, String level, int questions, int problems,
            Integer minutes) {
    }

    public record ComposeSpec(long seed, double negative, Integer minutes, List<ComposeSection> sections) {
    }

    public record Composed(String slug) {
    }

    private final MockStore store;
    private final TrackStore tracks;
    private final JsonMapper json;

    public Mocks(MockStore store, TrackStore tracks, JsonMapper json) {
        this.store = store;
        this.tracks = tracks;
        this.json = json;
    }

    // ---- Lookup ----

    public List<Mock.Summary> list() {
        Map<String, String> titles = trackTitles();
        return store.list().stream().map(m -> summary(m, titles.getOrDefault(m.track(), m.track()))).toList();
    }

    public Mock.Definition definition(String slug) {
        if (slug != null && slug.startsWith(COMPOSED_PREFIX)) {
            return build(decode(slug), slug);
        }
        return store.find(slug == null ? "" : slug).orElseThrow(() -> ApiExceptions.notFound("Mock test"));
    }

    public Mock.View view(String slug) {
        Mock.Definition d = definition(slug);
        List<Mock.SectionView> sections = d.sections().stream().map(s -> new Mock.SectionView(s.title(), s.minutes(),
                s.questionMarks(), s.targetSeconds(), s.items().stream().map(Mocks::question).toList(),
                s.problems().stream().map(k -> tracks.findProblem(k)
                        .orElseThrow(() -> ApiExceptions.notFound("Problem " + k))).toList(),
                s.problemMarks())).toList();
        return new Mock.View(d.slug(), d.track(), trackTitles().getOrDefault(d.track(), d.track()), d.title(),
                d.summary(), d.minutes(), d.negative(), d.timed(), MockLoader.round(d.maxScore()), sections);
    }

    static Mock.Question question(PracticeItem i) {
        return new Mock.Question(i.id(), i.type(), i.prompt(), i.code(), i.codeLang(), i.options(),
                i.itemType() == ItemType.FILL_BLANK ? PracticeItem.countBlanks(i.prompt()) : null, i.mistakeTopic());
    }

    private static Mock.Summary summary(Mock.Definition m, String trackTitle) {
        return new Mock.Summary(m.slug(), m.track(), trackTitle, m.title(), m.summary(), m.minutes(), m.negative(),
                m.timed(), m.questionCount(), m.problemCount(), MockLoader.round(m.maxScore()),
                m.sections().stream().map(s -> new Mock.SectionSummary(s.title(), s.minutes(), s.items().size(),
                        s.problems().size(), MockLoader.round(s.items().size() * s.questionMarks()
                                + s.problems().size() * s.problemMarks())))
                        .toList());
    }

    private Map<String, String> trackTitles() {
        Map<String, String> m = new HashMap<>();
        tracks.listTracks().forEach(t -> m.put(t.slug(), t.title()));
        return m;
    }

    // ---- Composer ----

    /** Checks a spec and returns its id. Building it once here reports pools that are too small. */
    public Composed compose(ComposeSpec spec) {
        String slug = COMPOSED_PREFIX + Base64.getUrlEncoder().withoutPadding()
                .encodeToString(json.writeValueAsString(spec).getBytes(StandardCharsets.UTF_8));
        if (slug.length() > MAX_ID) {
            throw new ApiExceptions.BadRequest("That mock is too large to compose.");
        }
        build(spec, slug);
        return new Composed(slug);
    }

    private ComposeSpec decode(String slug) {
        try {
            byte[] raw = Base64.getUrlDecoder().decode(slug.substring(COMPOSED_PREFIX.length()));
            return json.readValue(new String(raw, StandardCharsets.UTF_8), ComposeSpec.class);
        } catch (IllegalArgumentException | JacksonException e) {
            throw ApiExceptions.notFound("Mock test");
        }
    }

    Mock.Definition build(ComposeSpec spec, String slug) {
        if (spec == null || spec.sections() == null || spec.sections().isEmpty() || spec.sections().size() > 6) {
            throw new ApiExceptions.BadRequest("A mock needs 1 to 6 sections.");
        }
        if (spec.negative() < 0 || spec.negative() > 1) {
            throw new ApiExceptions.BadRequest("negative must be between 0 and 1.");
        }
        long timed = spec.sections().stream().filter(s -> s != null && s.minutes() != null).count();
        boolean allTimed = timed == spec.sections().size();
        if (timed != 0 && !allTimed) {
            throw new ApiExceptions.BadRequest("Give minutes to every section or to none.");
        }
        Map<String, String> titles = trackTitles();
        Set<String> usedItems = new HashSet<>();
        Set<String> usedProblems = new HashSet<>();
        List<Mock.Section> sections = new ArrayList<>();
        int questions = 0;
        for (int i = 0; i < spec.sections().size(); i++) {
            ComposeSection s = spec.sections().get(i);
            String where = "Section " + (i + 1);
            if (s == null || s.track() == null || !titles.containsKey(s.track())) {
                throw new ApiExceptions.BadRequest(where + ": choose a track.");
            }
            String level = s.level() == null ? "" : s.level();
            if (!level.isEmpty() && Level.parse(level).isEmpty()) {
                throw new ApiExceptions.BadRequest(where + ": unknown level.");
            }
            if (s.questions() < 0 || s.questions() > 50 || s.problems() < 0 || s.problems() > 3
                    || s.questions() + s.problems() == 0) {
                throw new ApiExceptions.BadRequest(where + ": choose 1 to 50 questions and up to 3 problems.");
            }
            if (s.minutes() != null && (s.minutes() < 1 || s.minutes() > 180)) {
                throw new ApiExceptions.BadRequest(where + ": minutes must be between 1 and 180.");
            }
            Random random = new Random(spec.seed() * 31 + i);
            List<PracticeItem> pool = new ArrayList<>(store.itemPool(s.track(), level));
            pool.removeIf(p -> usedItems.contains(p.id()));
            Collections.shuffle(pool, random);
            if (pool.size() < s.questions()) {
                throw new ApiExceptions.BadRequest(where + ": only " + pool.size() + " questions are available there.");
            }
            List<PracticeItem> items = List.copyOf(pool.subList(0, s.questions()));
            items.forEach(x -> usedItems.add(x.id()));
            List<String> problemPool = new ArrayList<>(store.problemPool(s.track(), level));
            problemPool.removeIf(usedProblems::contains);
            Collections.shuffle(problemPool, random);
            if (problemPool.size() < s.problems()) {
                throw new ApiExceptions.BadRequest(where + ": only " + problemPool.size() + " problems are available there.");
            }
            List<String> problems = List.copyOf(problemPool.subList(0, s.problems()));
            usedProblems.addAll(problems);
            questions += items.size();
            String title = s.title() != null && !s.title().isBlank() ? s.title().strip()
                    : titles.get(s.track()) + (level.isEmpty() ? "" : " · " + Level.parse(level).orElseThrow().label());
            if (title.length() > 80) {
                throw new ApiExceptions.BadRequest(where + ": the title is too long.");
            }
            sections.add(new Mock.Section(title, s.minutes(), items.isEmpty() ? 0 : 1, 0, items, problems, 10));
        }
        int minutes;
        if (allTimed) {
            minutes = sections.stream().mapToInt(Mock.Section::minutes).sum();
        } else {
            if (spec.minutes() == null || spec.minutes() < 1 || spec.minutes() > 300) {
                throw new ApiExceptions.BadRequest("minutes must be between 1 and 300.");
            }
            minutes = spec.minutes();
        }
        int total = Math.max(1, questions);
        List<Mock.Section> withTargets = sections.stream().map(s -> new Mock.Section(s.title(), s.minutes(),
                s.questionMarks(), MockLoader.defaultTarget(s.minutes() != null ? s.minutes() : minutes,
                        s.minutes() != null ? s.items().size() : total),
                s.items(), s.problems(), s.problemMarks())).toList();
        String track = spec.sections().getFirst().track();
        return new Mock.Definition(slug, 0, track, "Custom mock", "Composed from your choice of tracks.", minutes,
                spec.negative(), allTimed, withTargets);
    }

    // ---- Grading ----

    /**
     * Grades a submission. Right: + the question's marks. Wrong: − negative × marks. Blank: 0. A problem earns its
     * marks times the share of tests passed. {@code elapsedMs} is the server's own measure when it has one.
     */
    public Mock.Review grade(Mock.Definition d, Mock.Submission sub, Long elapsedMs, Long attemptId) {
        if (sub == null) {
            throw new ApiExceptions.BadRequest("Send the answers.");
        }
        Map<String, JsonNode> answers = sub.answers() == null ? Map.of() : sub.answers();
        Map<String, Integer> times = sub.timesMs() == null ? Map.of() : sub.timesMs();
        Map<String, Mock.ProblemRun> runs = sub.problems() == null ? Map.of() : sub.problems();
        Map<String, Integer> speed = new HashMap<>();
        store.speedTargets().forEach(t -> speed.put(t.topic(), t.seconds()));

        List<Mock.QuestionReview> questions = new ArrayList<>();
        List<Mock.ProblemReview> problems = new ArrayList<>();
        List<Mock.SectionReview> sections = new ArrayList<>();
        Map<String, int[]> topicCounts = new LinkedHashMap<>(); // questions, correct, timed answers, ms, target
        int correct = 0;
        int wrong = 0;
        int skipped = 0;
        double score = 0;
        for (int si = 0; si < d.sections().size(); si++) {
            Mock.Section s = d.sections().get(si);
            double sScore = 0;
            int sRight = 0;
            int sWrong = 0;
            int sSkip = 0;
            for (PracticeItem item : s.items()) {
                JsonNode a = answers.get(item.id());
                Integer ms = clampMs(times.get(item.id()));
                String verdict;
                double marks;
                if (!answered(item, a)) {
                    verdict = "skipped";
                    marks = 0;
                    sSkip++;
                } else if (Grading.isCorrect(item, a)) {
                    verdict = "right";
                    marks = s.questionMarks();
                    sRight++;
                } else {
                    verdict = "wrong";
                    marks = -d.negative() * s.questionMarks();
                    sWrong++;
                }
                sScore += marks;
                int target = speed.getOrDefault(item.mistakeTopic(), s.targetSeconds());
                questions.add(new Mock.QuestionReview(si, item, answered(item, a) ? a : null, verdict,
                        MockLoader.round(marks), s.questionMarks(), ms, target));
                int[] t = topicCounts.computeIfAbsent(item.mistakeTopic(), k -> new int[5]);
                t[0]++;
                t[1] += "right".equals(verdict) ? 1 : 0;
                if (ms != null && !"skipped".equals(verdict)) {
                    t[2]++;
                    t[3] += ms;
                }
                t[4] = target;
            }
            for (String key : s.problems()) {
                Problem p = tracks.findProblem(key).orElseThrow(() -> ApiExceptions.notFound("Problem " + key));
                Mock.ProblemRun run = runs.get(key);
                if (run == null || run.results() == null || run.results().isEmpty()) {
                    problems.add(new Mock.ProblemReview(si, key, p.title(), p.kind(), "not_attempted", 0, p.tests(),
                            0, s.problemMarks()));
                    continue;
                }
                if (run.lang() == null || !p.languages().contains(run.lang()) || "java".equals(run.lang())
                        || "cpp".equals(run.lang())) {
                    throw new ApiExceptions.BadRequest(p.title() + ": run it in the browser (JavaScript, TypeScript, "
                            + "Python or SQL).");
                }
                ProblemGrading.Result r = ProblemGrading.grade(tracks.testsWithExpected(key), run.results());
                double marks = r.total() == 0 ? 0 : s.problemMarks() * r.passed() / r.total();
                sScore += marks;
                problems.add(new Mock.ProblemReview(si, key, p.title(), p.kind(), r.verdict(), r.passed(), r.total(),
                        MockLoader.round(marks), s.problemMarks()));
            }
            Integer sMs = sub.sectionMs() != null && si < sub.sectionMs().size() ? clampMs(sub.sectionMs().get(si))
                    : null;
            sections.add(new Mock.SectionReview(s.title(), MockLoader.round(sScore),
                    MockLoader.round(s.items().size() * s.questionMarks() + s.problems().size() * s.problemMarks()),
                    sRight, sWrong, sSkip, sMs, s.minutes() == null ? null : s.minutes() * 60_000));
            score += sScore;
            correct += sRight;
            wrong += sWrong;
            skipped += sSkip;
        }
        List<Mock.TopicReview> topics = new ArrayList<>();
        topicCounts.forEach((k, v) -> topics.add(new Mock.TopicReview(k, v[0], v[1],
                v[2] == 0 ? null : Math.round(v[3] / 1000f / v[2]), v[4])));
        int limitMs = d.minutes() * 60_000;
        long elapsed = elapsedMs != null ? elapsedMs : sub.totalMs() == null ? 0 : sub.totalMs();
        return new Mock.Review(d.slug(), d.title(), d.track(), d.negative(), MockLoader.round(score),
                MockLoader.round(d.maxScore()), correct, wrong, skipped, sub.autoSubmitted(),
                elapsed > limitMs + GRACE_MS, clampMs(sub.totalMs()), limitMs, sections, questions, problems, topics,
                attemptId);
    }

    private static Integer clampMs(Integer ms) {
        return ms == null || ms < 0 ? null : Math.min(ms, 86_400_000);
    }

    /** A blank answer is not wrong: it loses nothing. */
    static boolean answered(PracticeItem item, JsonNode a) {
        if (a == null || a.isNull() || !a.isObject()) {
            return false;
        }
        return switch (item.itemType()) {
            case MCQ -> a.has("choice") && a.get("choice").isInt();
            case MULTI_SELECT -> a.has("choices") && a.get("choices").isArray() && !a.get("choices").isEmpty();
            case OUTPUT_PREDICTION -> a.has("text") && a.get("text").isString() && !a.get("text").asString().isBlank();
            case FILL_BLANK -> {
                JsonNode b = a.get("blanks");
                if (b == null || !b.isArray()) {
                    yield false;
                }
                boolean any = false;
                for (JsonNode x : b) {
                    any |= x.isString() && !x.asString().isBlank();
                }
                yield any;
            }
            case FLASHCARD -> false;
        };
    }
}
