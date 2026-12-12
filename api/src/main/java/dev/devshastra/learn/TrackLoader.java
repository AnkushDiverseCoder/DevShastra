package dev.devshastra.learn;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import org.springframework.stereotype.Component;

import dev.devshastra.catalog.QualityRules;
import dev.devshastra.common.Slugs;
import dev.devshastra.learn.TrackBundle.CheckpointData;
import dev.devshastra.learn.TrackBundle.DocData;
import dev.devshastra.learn.TrackBundle.LessonData;
import dev.devshastra.learn.TrackBundle.LevelData;
import dev.devshastra.learn.TrackBundle.ProblemData;
import dev.devshastra.learn.TrackBundle.SetData;
import dev.devshastra.learn.TrackBundle.TargetData;
import dev.devshastra.learn.TrackBundle.TargetTrack;
import dev.devshastra.learn.TrackBundle.TrackData;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.dataformat.yaml.YAMLMapper;

/**
 * Reads portal tracks. Layout:
 *
 * <pre>
 * content/tracks.yaml                                  list of tracks (order = order on the site)
 * content/tracks/&lt;track&gt;/track.yaml                  roadmap and the four level descriptions
 * content/tracks/&lt;track&gt;/&lt;level&gt;/lessons/NN-slug.mdx   lesson: YAML front-matter, then MDX
 * content/tracks/&lt;track&gt;/&lt;level&gt;/practice/NN-slug.yaml practice set
 * content/tracks/&lt;track&gt;/&lt;level&gt;/mistakes.mdx         optional "common mistakes" page
 * content/tracks/&lt;track&gt;/&lt;level&gt;/problems/NN-slug/   problem: problem.yaml, tests/NN.in + NN.out, solutions/
 *     kind code: solutions/Main.java, solution.py, solution.js, solution.cpp
 *     kind sql:  schema.sql, solutions/solution.sql, check.sql (script mode), optional starter.sql
 *     kind rest: solutions/solution.py, solution.js; tests/NN.in are sandbox fixtures (JSON); rest.start in problem.yaml
 * </pre>
 *
 * Track, level and order come from the path. Every problem is added to {@code errors}.
 */
@Component
public class TrackLoader {

    static final Pattern NUMBERED = Pattern.compile("^(\\d{2,3})-([a-z0-9]+(?:-[a-z0-9]+)*)\\.(mdx|yaml)$");
    static final Set<String> REVIEW = Set.of("verified", "needs-human-review");
    static final String LESSON_KEY = "^[a-z0-9-]+/(basic|intermediate|advanced|interview)/[a-z0-9-]+$";

    record TrackFile(String slug, String title, String tagline, String icon, Integer passMark, List<String> library) {
    }

    record LevelFile(String title, String summary, List<String> outcomes) {
    }

    record TrackDetailFile(String roadmap, Map<String, LevelFile> levels) {
    }

    record DocFile(String title, String url) {
    }

    record LessonFront(String id, String title, String summary, Integer estimated_minutes, String review,
            List<String> prerequisites, List<String> tags, String topic, List<DocFile> docs) {
    }

    record SetFile(String title, String summary, List<PracticeItem> items) {
    }

    record ExampleFile(Integer test, String explanation) {
    }

    record LimitsFile(Integer time_ms) {
    }

    record SqlFile(String mode, Boolean ordered, List<String> columns) {
    }

    record CheckpointFile(String title, String summary, Integer minutes, List<PracticeItem> items) {
    }

    static final int MIN_CHECKPOINT_ITEMS = 5;
    static final int MAX_CHECKPOINT_ITEMS = 40;

    record RestFile(String start) {
    }

    record ProblemFile(String title, String summary, String difficulty, String review, List<String> tags,
            String kind, SqlFile sql, RestFile rest, String statement, String input_format, String output_format,
            List<String> constraints, List<ExampleFile> examples, List<String> hints, String approach,
            Problem.Complexity complexity, LimitsFile limits, List<DocFile> docs) {
    }

    static final Set<String> SQL_MODES = Set.of("query", "script");

    static final Pattern PROBLEM_DIR = Pattern.compile("^(\\d{2,3})-([a-z0-9]+(?:-[a-z0-9]+)*)$");
    static final Pattern TEST_FILE = Pattern.compile("^(\\d{2,3})\\.(in|out)$");
    static final Set<String> DIFFICULTY = Set.of("easy", "medium", "hard");
    static final int MIN_TESTS = 5;
    static final long MAX_TEST_BYTES = 2L * 1024 * 1024;

    private final JsonMapper json = JsonMapper.builder().build();
    private final YAMLMapper yaml = YAMLMapper.builder()
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .build();

    /**
     * @param topicKeys library topic keys ("section/topic") that lessons may point to
     */
    public List<TrackData> load(Path root, Set<String> topicKeys, List<String> errors) {
        Path list = root.resolve("tracks.yaml");
        if (!Files.exists(list)) {
            return List.of();
        }
        List<TrackFile> files = readYaml(list, new TypeReference<>() { }, errors);
        if (files == null) {
            return List.of();
        }
        List<TrackData> tracks = new ArrayList<>();
        Set<String> slugs = new HashSet<>();
        Set<String> itemIds = new HashSet<>();
        int position = 0;
        for (TrackFile t : files) {
            String where = "tracks.yaml › " + t.slug();
            if (!Slugs.isSlug(t.slug())) {
                errors.add(where + ": slug must be lowercase words joined by hyphens");
                continue;
            }
            if (!slugs.add(t.slug())) {
                errors.add(where + ": duplicate track slug");
                continue;
            }
            if (blank(t.title())) {
                errors.add(where + ": title is required");
            }
            int passMark = t.passMark() == null ? 70 : t.passMark();
            if (passMark < 1 || passMark > 100) {
                errors.add(where + ": passMark must be between 1 and 100");
            }
            TrackData track = loadTrack(root.resolve("tracks").resolve(t.slug()), t, ++position, passMark, topicKeys,
                    itemIds, errors);
            if (track != null) {
                tracks.add(track);
            }
        }
        Path tracksDir = root.resolve("tracks");
        if (Files.isDirectory(tracksDir)) {
            for (Path dir : listDirs(tracksDir)) {
                if (!slugs.contains(dir.getFileName().toString())) {
                    errors.add("tracks/" + dir.getFileName() + "/: folder is not listed in tracks.yaml");
                }
            }
        }
        checkPrerequisites(tracks, errors);
        return tracks;
    }

    record TargetFile(String slug, String title, String summary, List<TargetTrackFile> tracks) {
    }

    record TargetTrackFile(String track, String upTo, Integer weight) {
    }

    /** Reads content/targets.yaml (optional). Every track it names must exist. */
    public List<TargetData> loadTargets(Path root, List<TrackData> tracks, List<String> errors) {
        Path file = root.resolve("targets.yaml");
        if (!Files.exists(file)) {
            return List.of();
        }
        List<TargetFile> files = readYaml(file, new TypeReference<>() { }, errors);
        if (files == null) {
            return List.of();
        }
        Set<String> known = new HashSet<>();
        tracks.forEach(t -> known.add(t.slug()));
        Set<String> slugs = new HashSet<>();
        List<TargetData> out = new ArrayList<>();
        for (TargetFile t : files) {
            String where = "targets.yaml › " + t.slug();
            if (!Slugs.isSlug(t.slug()) || !slugs.add(t.slug())) {
                errors.add(where + ": slug must be unique lowercase words joined by hyphens");
                continue;
            }
            if (blank(t.title())) {
                errors.add(where + ": title is required");
            }
            if (t.tracks() == null || t.tracks().isEmpty()) {
                errors.add(where + ": list at least one track");
                continue;
            }
            List<TargetTrack> list = new ArrayList<>();
            Set<String> seen = new HashSet<>();
            for (TargetTrackFile w : t.tracks()) {
                String at = where + " › " + w.track();
                Level upTo = w.upTo() == null ? null : Level.parse(w.upTo()).orElse(null);
                if (!known.contains(w.track())) {
                    errors.add(at + ": no such track");
                } else if (!seen.add(w.track())) {
                    errors.add(at + ": track listed twice");
                } else if (upTo == null) {
                    errors.add(at + ": upTo must be basic, intermediate, advanced or interview");
                } else if (w.weight() == null || w.weight() < 1 || w.weight() > 5) {
                    errors.add(at + ": weight must be 1 to 5");
                } else {
                    list.add(new TargetTrack(w.track(), upTo, w.weight()));
                }
            }
            out.add(new TargetData(t.slug(), out.size() + 1, t.title(), t.summary() == null ? "" : t.summary().strip(), list));
        }
        return out;
    }

    private TrackData loadTrack(Path dir, TrackFile t, int position, int passMark, Set<String> topicKeys,
            Set<String> itemIds, List<String> errors) {
        String where = "tracks/" + t.slug();
        TrackDetailFile detail = readYaml(dir.resolve("track.yaml"), new TypeReference<>() { }, errors);
        if (detail == null) {
            return null;
        }
        if (blank(detail.roadmap())) {
            errors.add(where + "/track.yaml: roadmap is required");
        }
        Map<Level, LevelFile> levelFiles = new EnumMap<>(Level.class);
        for (Map.Entry<String, LevelFile> e : (detail.levels() == null ? Map.<String, LevelFile>of() : detail.levels())
                .entrySet()) {
            Level level = Level.parse(e.getKey()).orElse(null);
            if (level == null) {
                errors.add(where + "/track.yaml: unknown level '" + e.getKey() + "'; use basic, intermediate, advanced or interview");
            } else {
                levelFiles.put(level, e.getValue());
            }
        }
        for (Path sub : listDirs(dir)) {
            if (Level.parse(sub.getFileName().toString()).isEmpty()) {
                errors.add(where + "/" + sub.getFileName() + "/: folder must be a level (basic, intermediate, advanced, interview)");
            }
        }
        List<LevelData> levels = new ArrayList<>();
        for (Level level : Level.values()) {
            LevelFile lf = levelFiles.get(level);
            String at = where + "/track.yaml › levels." + level.id();
            if (lf == null || blank(lf.title()) || blank(lf.summary())) {
                errors.add(at + ": every level needs a title and a summary");
                continue;
            }
            Path levelDir = dir.resolve(level.id());
            String lw = where + "/" + level.id();
            List<LessonData> lessons = loadLessons(levelDir.resolve("lessons"), t.slug(), level, lw, topicKeys, errors);
            List<SetData> sets = loadSets(levelDir.resolve("practice"), lw, itemIds, errors);
            List<ProblemData> problems = loadProblems(levelDir.resolve("problems"), t.slug(), level, lw, errors);
            String mistakes = readText(levelDir.resolve("mistakes.mdx"));
            CheckpointData checkpoint = loadCheckpoint(levelDir.resolve("checkpoint.yaml"), lw, itemIds, errors);
            levels.add(new LevelData(level, lf.title().strip(), lf.summary().strip(), list(lf.outcomes()), mistakes,
                    lessons, sets, problems, checkpoint));
        }
        return new TrackData(t.slug(), position, nz(t.title()).strip(), nz(t.tagline()).strip(),
                blank(t.icon()) ? "book" : t.icon().strip(), passMark, nz(detail.roadmap()).strip(), list(t.library()),
                levels);
    }

    private List<LessonData> loadLessons(Path dir, String track, Level level, String where, Set<String> topicKeys,
            List<String> errors) {
        List<LessonData> lessons = new ArrayList<>();
        Set<String> slugs = new HashSet<>();
        for (Path file : listFiles(dir)) {
            String name = file.getFileName().toString();
            String at = where + "/lessons/" + name;
            Matcher m = NUMBERED.matcher(name);
            if (!m.matches() || !m.group(3).equals("mdx")) {
                errors.add(at + ": lesson files must be named like 01-lesson-slug.mdx");
                continue;
            }
            String slug = m.group(2);
            if (slug.equals("practice") || slug.equals("mistakes")) {
                errors.add(at + ": '" + slug + "' is used by the site itself; pick another lesson slug");
                continue;
            }
            if (!slugs.add(slug)) {
                errors.add(at + ": duplicate lesson slug '" + slug + "'");
                continue;
            }
            String text = readText(file);
            String[] parts = splitFrontMatter(text);
            if (parts == null) {
                errors.add(at + ": must start with YAML front-matter between --- lines");
                continue;
            }
            LessonFront front;
            try {
                front = yaml.readValue(parts[0], LessonFront.class);
            } catch (JacksonException e) {
                errors.add(at + ": front-matter: " + e.getOriginalMessage());
                continue;
            }
            if (front == null) {
                errors.add(at + ": front-matter is empty");
                continue;
            }
            String key = track + "/" + level.id() + "/" + slug;
            if (!blank(front.id()) && !front.id().strip().equals(key)) {
                errors.add(at + ": id must be '" + key + "' (track/level/slug from the path)");
            }
            if (blank(front.title())) {
                errors.add(at + ": title is required");
            }
            if (blank(front.summary())) {
                errors.add(at + ": summary is required");
            }
            int minutes = front.estimated_minutes() == null ? 0 : front.estimated_minutes();
            if (minutes < 1 || minutes > 120) {
                errors.add(at + ": estimated_minutes must be between 1 and 120");
            }
            if (front.review() == null || !REVIEW.contains(front.review())) {
                errors.add(at + ": review must be 'verified' or 'needs-human-review'");
            }
            List<DocData> docs = docs(front.docs(), at, errors);
            if (docs.isEmpty()) {
                errors.add(at + ": at least one official docs link is required");
            }
            for (String p : list(front.prerequisites())) {
                if (p == null || !p.matches(LESSON_KEY)) {
                    errors.add(at + ": prerequisite '" + p + "' must look like track/level/lesson-slug");
                }
            }
            String topic = blank(front.topic()) ? null : front.topic().strip();
            if (topic != null && !topicKeys.contains(topic)) {
                errors.add(at + ": library topic '" + topic + "' does not exist");
            }
            String body = parts[1].strip();
            if (body.isEmpty()) {
                errors.add(at + ": the lesson body is empty");
            }
            lessons.add(new LessonData(slug, Integer.parseInt(m.group(1)), nz(front.title()).strip(),
                    nz(front.summary()).strip(), minutes, front.review(), list(front.prerequisites()),
                    list(front.tags()), topic, docs, body));
        }
        return lessons;
    }

    /** {@code <level>/checkpoint.yaml}: title, summary, minutes (suggested time) and items. No flashcards. */
    private CheckpointData loadCheckpoint(Path file, String where, Set<String> itemIds, List<String> errors) {
        if (!Files.isRegularFile(file)) {
            return null;
        }
        String at = where + "/checkpoint.yaml";
        CheckpointFile cp = readYaml(file, new TypeReference<>() { }, errors);
        if (cp == null) {
            return null;
        }
        if (blank(cp.title())) {
            errors.add(at + ": title is required");
        }
        if (cp.minutes() == null || cp.minutes() < 1 || cp.minutes() > 240) {
            errors.add(at + ": minutes must be between 1 and 240");
        }
        List<PracticeItem> items = new ArrayList<>();
        for (PracticeItem item : list(cp.items())) {
            if (item != null && ItemType.FLASHCARD.id().equals(item.type())) {
                errors.add(at + " › " + item.id() + ": a checkpoint cannot have flashcards (they are self-graded)");
            } else if (checkItem(item, at, itemIds, errors)) {
                items.add(prepare(item));
            }
        }
        if (items.size() < MIN_CHECKPOINT_ITEMS || items.size() > MAX_CHECKPOINT_ITEMS) {
            errors.add(at + ": a checkpoint needs " + MIN_CHECKPOINT_ITEMS + " to " + MAX_CHECKPOINT_ITEMS + " items");
        }
        return new CheckpointData(nz(cp.title()).strip(), nz(cp.summary()).strip(),
                cp.minutes() == null ? 1 : cp.minutes(), items);
    }

    private List<SetData> loadSets(Path dir, String where, Set<String> itemIds, List<String> errors) {
        List<SetData> sets = new ArrayList<>();
        Set<String> slugs = new HashSet<>();
        for (Path file : listFiles(dir)) {
            String name = file.getFileName().toString();
            String at = where + "/practice/" + name;
            Matcher m = NUMBERED.matcher(name);
            if (!m.matches() || !m.group(3).equals("yaml")) {
                errors.add(at + ": practice files must be named like 01-set-slug.yaml");
                continue;
            }
            if (!slugs.add(m.group(2))) {
                errors.add(at + ": duplicate practice set slug");
                continue;
            }
            SetFile set = readYaml(file, new TypeReference<>() { }, errors);
            if (set == null) {
                continue;
            }
            if (blank(set.title())) {
                errors.add(at + ": title is required");
            }
            List<PracticeItem> items = new ArrayList<>();
            for (PracticeItem item : list(set.items())) {
                if (checkItem(item, at, itemIds, errors)) {
                    items.add(prepare(item));
                }
            }
            if (items.isEmpty()) {
                errors.add(at + ": a practice set needs at least one item");
            }
            sets.add(new SetData(m.group(2), Integer.parseInt(m.group(1)), nz(set.title()).strip(),
                    nz(set.summary()).strip(), items));
        }
        return sets;
    }

    private List<ProblemData> loadProblems(Path dir, String track, Level level, String where, List<String> errors) {
        List<ProblemData> problems = new ArrayList<>();
        for (Path file : listFiles(dir)) {
            errors.add(where + "/problems/" + file.getFileName() + ": only problem folders belong here");
        }
        for (Path pdir : listDirs(dir)) {
            String name = pdir.getFileName().toString();
            String at = where + "/problems/" + name;
            Matcher m = PROBLEM_DIR.matcher(name);
            if (!m.matches()) {
                errors.add(at + "/: problem folders must be named like 01-problem-slug");
                continue;
            }
            int before = errors.size();
            ProblemFile f = readYaml(pdir.resolve("problem.yaml"), new TypeReference<>() { }, errors);
            if (f == null) {
                continue;
            }
            String slug = m.group(2);
            String key = track + "/" + level.id() + "/" + slug;
            String kind = blank(f.kind()) ? Problem.CODE : f.kind().strip();
            if (!Problem.KINDS.contains(kind)) {
                errors.add(at + "/problem.yaml: kind must be code, sql or rest");
                continue;
            }
            for (String[] field : new String[][] {{"title", f.title()}, {"summary", f.summary()},
                    {"statement", f.statement()}, {"output_format", f.output_format()}, {"approach", f.approach()}}) {
                if (blank(field[1])) {
                    errors.add(at + "/problem.yaml: " + field[0] + " is required");
                }
            }
            if (Problem.CODE.equals(kind) && blank(f.input_format())) {
                errors.add(at + "/problem.yaml: input_format is required");
            }
            Problem.Sql sql = null;
            String starter = null;
            if (Problem.SQL.equals(kind)) {
                SqlFile sf = f.sql() == null ? new SqlFile(null, null, null) : f.sql();
                String mode = blank(sf.mode()) ? "query" : sf.mode().strip();
                if (!SQL_MODES.contains(mode)) {
                    errors.add(at + "/problem.yaml: sql.mode must be query or script");
                }
                String schema = readText(pdir.resolve("schema.sql"));
                if (schema.isEmpty()) {
                    errors.add(at + "/schema.sql: an SQL problem needs the schema its tests' data goes into");
                }
                String check = readText(pdir.resolve("check.sql"));
                if ("script".equals(mode) && check.isEmpty()) {
                    errors.add(at + "/check.sql: a script-mode problem needs the query that shows the result");
                } else if ("query".equals(mode) && !check.isEmpty()) {
                    errors.add(at + "/check.sql: only script-mode problems have a check query");
                }
                if (list(sf.columns()).isEmpty()) {
                    errors.add(at + "/problem.yaml: sql.columns lists the result's column names");
                }
                sql = new Problem.Sql(mode, schema, check.isEmpty() ? null : check, Boolean.TRUE.equals(sf.ordered()),
                        list(sf.columns()));
                String st = readText(pdir.resolve("starter.sql"));
                starter = st.isEmpty() ? null : st + "\n";
            } else if (f.sql() != null) {
                errors.add(at + "/problem.yaml: only kind: sql problems have an sql block");
            }
            Problem.Rest rest = null;
            if (Problem.REST.equals(kind)) {
                String start = f.rest() == null ? null : f.rest().start();
                if (blank(start) || !start.strip().startsWith("/")) {
                    errors.add(at + "/problem.yaml: rest.start is the endpoint the starter code calls, such as /users");
                } else {
                    rest = new Problem.Rest(Problem.Rest.BASE, start.strip());
                }
            } else if (f.rest() != null) {
                errors.add(at + "/problem.yaml: only kind: rest problems have a rest block");
            }
            if (f.difficulty() == null || !DIFFICULTY.contains(f.difficulty())) {
                errors.add(at + "/problem.yaml: difficulty must be easy, medium or hard");
            }
            if (f.review() == null || !REVIEW.contains(f.review())) {
                errors.add(at + "/problem.yaml: review must be 'verified' or 'needs-human-review'");
            }
            List<String> hints = list(f.hints()).stream().filter(h -> !blank(h)).map(String::strip).toList();
            if (hints.size() != 3) {
                errors.add(at + "/problem.yaml: exactly 3 hints are required, from a nudge to almost the answer");
            }
            if (f.complexity() == null || blank(f.complexity().time()) || blank(f.complexity().space())) {
                errors.add(at + "/problem.yaml: complexity needs time and space");
            }
            int timeMs = f.limits() == null || f.limits().time_ms() == null ? 2000 : f.limits().time_ms();
            if (timeMs < 500 || timeMs > 10000) {
                errors.add(at + "/problem.yaml: limits.time_ms must be between 500 and 10000");
            }
            List<DocData> docs = docs(f.docs(), at + "/problem.yaml", errors);
            if (docs.isEmpty()) {
                errors.add(at + "/problem.yaml: at least one official docs link is required");
            }

            List<Problem.Test> tests = loadTests(pdir.resolve("tests"), at, errors);
            if (Problem.REST.equals(kind)) {
                for (Problem.Test t : tests) {
                    try {
                        if (!json.readTree(t.input()).isObject()) {
                            errors.add(at + "/tests/%02d.in: the sandbox data must be a JSON object".formatted(t.no()));
                        }
                    } catch (JacksonException e) {
                        errors.add(at + "/tests/%02d.in: the sandbox data is not valid JSON".formatted(t.no()));
                    }
                }
            }
            Map<Integer, Problem.Test> byNo = new HashMap<>();
            tests.forEach(t -> byNo.put(t.no(), t));
            List<Problem.Example> examples = new ArrayList<>();
            Set<Integer> exampleNos = new HashSet<>();
            for (ExampleFile e : list(f.examples())) {
                Problem.Test t = e == null || e.test() == null ? null : byNo.get(e.test());
                if (t == null) {
                    errors.add(at + "/problem.yaml: every example must name an existing test (test: 3 means tests/03.in)");
                } else if (exampleNos.add(t.no())) {
                    examples.add(new Problem.Example(t.no(), t.input(), t.expected(), nz(e.explanation()).strip()));
                }
            }
            if (examples.isEmpty()) {
                errors.add(at + "/problem.yaml: at least one example is required");
            }
            List<Problem.Test> marked = tests.stream()
                    .map(t -> new Problem.Test(t.no(), t.input(), t.expected(), exampleNos.contains(t.no()))).toList();

            Map<String, String> solutions = new LinkedHashMap<>();
            for (Map.Entry<String, String> e : new java.util.TreeMap<>(Problem.SOLUTION_FILES.get(kind)).entrySet()) {
                String code = readText(pdir.resolve("solutions").resolve(e.getValue()));
                if (code.isEmpty()) {
                    errors.add(at + "/solutions/" + e.getValue() + ": a reference solution is required in every language");
                } else {
                    solutions.put(e.getKey(), code);
                }
            }
            if (errors.size() > before) {
                continue;
            }
            Problem problem = new Problem(key, track, level.id(), slug, Integer.parseInt(m.group(1)), f.title().strip(),
                    f.summary().strip(), f.difficulty(), f.review(), list(f.tags()), f.statement().strip(),
                    nz(f.input_format()).strip(), f.output_format().strip(), list(f.constraints()), examples, hints,
                    f.approach().strip(), f.complexity(), timeMs,
                    docs.stream().map(d -> new TrackDtos.Doc(d.title(), d.url())).toList(), marked.size(), kind,
                    Problem.LANGUAGES.get(kind), sql, starter, rest);
            problems.add(new ProblemData(problem, marked, solutions));
        }
        return problems;
    }

    private static List<Problem.Test> loadTests(Path dir, String at, List<String> errors) {
        Map<Integer, String[]> pairs = new java.util.TreeMap<>();
        for (Path file : listFiles(dir)) {
            Matcher m = TEST_FILE.matcher(file.getFileName().toString());
            if (!m.matches()) {
                errors.add(at + "/tests/" + file.getFileName() + ": test files must be named like 01.in and 01.out");
                continue;
            }
            try {
                if (Files.size(file) > MAX_TEST_BYTES) {
                    errors.add(at + "/tests/" + file.getFileName() + ": a test file must be at most 2 MB");
                    continue;
                }
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
            String[] pair = pairs.computeIfAbsent(Integer.parseInt(m.group(1)), k -> new String[2]);
            String text;
            try {
                text = Files.readString(file, StandardCharsets.UTF_8);
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
            pair[m.group(2).equals("in") ? 0 : 1] = text;
        }
        List<Problem.Test> tests = new ArrayList<>();
        int expectedNo = 1;
        for (Map.Entry<Integer, String[]> e : pairs.entrySet()) {
            String name = String.format("%02d", e.getKey());
            if (e.getKey() != expectedNo++) {
                errors.add(at + "/tests/: tests must be numbered 01, 02, 03 … without gaps (" + name + " is out of order)");
            }
            if (e.getValue()[0] == null || e.getValue()[1] == null) {
                errors.add(at + "/tests/" + name + ": needs both " + name + ".in and " + name + ".out");
                continue;
            }
            tests.add(new Problem.Test(e.getKey(), e.getValue()[0], Grading.normalizeOutput(e.getValue()[1]), false));
        }
        if (tests.size() < MIN_TESTS) {
            errors.add(at + "/tests/: at least " + MIN_TESTS + " tests are required");
        }
        return tests;
    }

    /** Validates one item. Returns true when it is usable. */
    static final List<String> IAM_OPTIONS = List.of("Allowed", "Denied");
    private static final JsonMapper PRETTY = JsonMapper.builder().enable(tools.jackson.databind.SerializationFeature.INDENT_OUTPUT).build();

    /** An IAM item: the evaluator must agree with the answer, and the scenario becomes the code shown. */
    static void checkIam(PracticeItem item, ItemType type, String at, List<String> errors) {
        if (type != ItemType.MCQ || !IAM_OPTIONS.equals(item.options())) {
            errors.add(at + ": an iam item is an mcq with options [Allowed, Denied]");
            return;
        }
        if (!blank(item.code())) {
            errors.add(at + ": an iam item's code is made from the scenario; leave code out");
        }
        try {
            IamPolicy.Result r = IamPolicy.evaluate(item.iam());
            int expected = r.decision().equals("Allow") ? 0 : 1;
            if (item.answer() == null || item.answer() != expected) {
                errors.add(at + ": the evaluator says " + r.decision() + " (" + r.reason()
                        + (r.by() == null ? "" : ", " + r.by()) + "), but answer is " + item.answer());
            }
        } catch (IamPolicy.Invalid ex) {
            errors.add(at + ": iam scenario: " + ex.getMessage());
        }
    }

    /** What is stored: IAM items show their scenario as JSON code. */
    static PracticeItem prepare(PracticeItem item) {
        return item.iam() == null ? item : item.withCode(PRETTY.writeValueAsString(item.iam()), "json");
    }

    static boolean checkItem(PracticeItem item, String where, Set<String> itemIds, List<String> errors) {
        String at = where + " › " + (item == null ? "?" : item.id());
        int before = errors.size();
        if (item == null || !Slugs.isSlug(item.id())) {
            errors.add(at + ": id must be lowercase words joined by hyphens");
            return false;
        }
        if (!itemIds.add(item.id())) {
            errors.add(at + ": item id is already used (ids are unique across all tracks)");
        }
        ItemType type = ItemType.parse(item.type()).orElse(null);
        if (type == null) {
            errors.add(at + ": type must be one of mcq, multi_select, output_prediction, fill_blank, flashcard");
            return false;
        }
        if (blank(item.prompt())) {
            errors.add(at + ": prompt is required");
        }
        if (!QualityRules.isDocsUrl(item.docs())) {
            errors.add(at + ": docs must be an https link to official documentation");
        }
        if (item.review() == null || !REVIEW.contains(item.review())) {
            errors.add(at + ": review must be 'verified' or 'needs-human-review'");
        }
        if (type != ItemType.FLASHCARD && blank(item.explanation())) {
            errors.add(at + ": explanation is required");
        }
        if (!blank(item.code()) && blank(item.codeLang())) {
            errors.add(at + ": codeLang is required when code is given");
        }
        int options = item.options() == null ? 0 : item.options().size();
        if (item.iam() != null) {
            checkIam(item, type, at, errors);
        }
        switch (type) {
            case MCQ -> {
                if (options < 2 || options > 6) {
                    errors.add(at + ": mcq needs 2 to 6 options");
                } else if (item.answer() == null || item.answer() < 0 || item.answer() >= options) {
                    errors.add(at + ": answer must be the 0-based index of the correct option");
                }
                if (options > 0 && new HashSet<>(item.options()).size() != options) {
                    errors.add(at + ": options must be different from each other");
                }
            }
            case MULTI_SELECT -> {
                if (options < 3 || options > 8) {
                    errors.add(at + ": multi_select needs 3 to 8 options");
                } else if (item.answers() == null || item.answers().isEmpty()
                        || item.answers().stream().anyMatch(a -> a == null || a < 0 || a >= options)
                        || new HashSet<>(item.answers()).size() != item.answers().size()) {
                    errors.add(at + ": answers must be distinct 0-based indexes of the correct options");
                }
            }
            case OUTPUT_PREDICTION -> {
                if (blank(item.code())) {
                    errors.add(at + ": output_prediction needs code");
                }
                if (item.expected() == null) {
                    errors.add(at + ": output_prediction needs expected (the exact output)");
                }
            }
            case FILL_BLANK -> {
                int count = PracticeItem.countBlanks(item.prompt());
                List<List<String>> blanks = item.blanks() == null ? List.of() : item.blanks();
                if (count == 0) {
                    errors.add(at + ": fill_blank prompt needs at least one ___");
                } else if (blanks.size() != count) {
                    errors.add(at + ": blanks must list accepted answers for each of the " + count + " ___");
                } else if (blanks.stream().anyMatch(b -> b == null || b.isEmpty() || b.stream().anyMatch(TrackLoader::blank))) {
                    errors.add(at + ": every blank needs at least one non-empty accepted answer");
                }
            }
            case FLASHCARD -> {
                if (blank(item.back())) {
                    errors.add(at + ": flashcard needs back");
                }
            }
        }
        return errors.size() == before;
    }

    private void checkPrerequisites(List<TrackData> tracks, List<String> errors) {
        Map<String, LessonData> keys = new HashMap<>();
        for (TrackData t : tracks) {
            for (LevelData l : t.levels()) {
                for (LessonData lesson : l.lessons()) {
                    keys.put(t.slug() + "/" + l.level().id() + "/" + lesson.slug(), lesson);
                }
            }
        }
        for (Map.Entry<String, LessonData> e : keys.entrySet()) {
            for (String p : e.getValue().prerequisites()) {
                if (p != null && p.matches(LESSON_KEY) && !keys.containsKey(p)) {
                    errors.add("tracks/" + e.getKey() + ": prerequisite '" + p + "' does not exist");
                }
                if (e.getKey().equals(p)) {
                    errors.add("tracks/" + e.getKey() + ": a lesson cannot be its own prerequisite");
                }
            }
        }
    }

    /** Returns [front-matter, body], or null when the file does not start with front-matter. */
    static String[] splitFrontMatter(String text) {
        String s = text.replace("\r\n", "\n");
        if (!s.startsWith("---\n")) {
            return null;
        }
        int end = s.indexOf("\n---\n", 3);
        if (end < 0) {
            if (s.endsWith("\n---")) {
                return new String[] {s.substring(4, s.length() - 4), ""};
            }
            return null;
        }
        return new String[] {s.substring(4, end), s.substring(end + 5)};
    }

    private static List<DocData> docs(List<DocFile> files, String at, List<String> errors) {
        Map<String, DocData> out = new LinkedHashMap<>();
        for (DocFile d : list(files)) {
            if (d == null || blank(d.title()) || !QualityRules.isDocsUrl(d.url())) {
                errors.add(at + ": every doc needs a title and an https url");
            } else {
                out.putIfAbsent(d.url().strip(), new DocData(d.title().strip(), d.url().strip()));
            }
        }
        return List.copyOf(out.values());
    }

    private <T> T readYaml(Path file, TypeReference<T> type, List<String> errors) {
        if (!Files.isRegularFile(file)) {
            errors.add(file + " is missing");
            return null;
        }
        try {
            return yaml.readValue(file.toFile(), type);
        } catch (JacksonException e) {
            errors.add(file + ": " + e.getOriginalMessage());
            return null;
        }
    }

    private static String readText(Path file) {
        if (!Files.isRegularFile(file)) {
            return "";
        }
        try {
            return Files.readString(file, StandardCharsets.UTF_8).strip();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static List<Path> listDirs(Path dir) {
        if (!Files.isDirectory(dir)) {
            return List.of();
        }
        try (Stream<Path> s = Files.list(dir)) {
            return s.filter(Files::isDirectory).filter(p -> !p.getFileName().toString().startsWith(".")).sorted().toList();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static List<Path> listFiles(Path dir) {
        if (!Files.isDirectory(dir)) {
            return List.of();
        }
        try (Stream<Path> s = Files.list(dir)) {
            return s.filter(Files::isRegularFile).filter(p -> !p.getFileName().toString().startsWith(".")).sorted().toList();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static <T> List<T> list(List<T> value) {
        return value == null ? List.of() : value;
    }

    static boolean blank(String s) {
        return s == null || s.isBlank();
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }
}
