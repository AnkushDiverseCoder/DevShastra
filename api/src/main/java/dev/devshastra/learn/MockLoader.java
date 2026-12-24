package dev.devshastra.learn;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.stream.Stream;

import com.fasterxml.jackson.annotation.Nulls;

import org.springframework.stereotype.Component;

import dev.devshastra.learn.TrackBundle.TrackData;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.dataformat.yaml.YAMLMapper;

/**
 * Reads the mock tests and the speed targets:
 *
 * <pre>
 * content/mocks/NN-slug.yaml   title, summary, track, negative, minutes (untimed sections only), sections
 * content/speed.yaml           [{topic, label, seconds}]: seconds per question to aim for, per topic
 * </pre>
 *
 * <p>A section has a title, optional minutes (either every section has its own timer, or none has and the mock
 * has one overall), marks (the section's total for its questions; default one per question), optional
 * targetSeconds, items and problems. An item is {@code {ref: <item id>}}, pointing at any practice item, or a
 * full inline item (same fields as practice; ids are unique across tracks and mocks). Problems are problem keys
 * ({@code track/level/slug}); each is worth problemMarks (default 10).
 */
@Component
public class MockLoader {

    static final int MAX_SECTIONS = 8;
    static final int MAX_QUESTIONS = 200;
    static final int MAX_PROBLEMS = 6;

    record MockFile(String title, String summary, String track, Double negative, Integer minutes,
            List<SectionFile> sections) {
    }

    record SectionFile(String title, Integer minutes, Double marks, Integer targetSeconds, List<JsonNode> items,
            List<String> problems, Double problemMarks) {
    }

    private final YAMLMapper yaml = YAMLMapper.builder().enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .changeDefaultNullHandling(h -> h.withContentNulls(Nulls.FAIL)) // an unquoted null in a list is a mistake
            .build();

    public List<Mock.Definition> load(Path root, List<TrackData> tracks, List<String> errors) {
        Map<String, PracticeItem> byId = new HashMap<>();
        Set<String> problemKeys = new HashSet<>();
        Set<String> trackSlugs = new HashSet<>();
        for (TrackData t : tracks) {
            trackSlugs.add(t.slug());
            for (var l : t.levels()) {
                l.sets().forEach(s -> s.items().forEach(i -> byId.put(i.id(), i)));
                if (l.checkpoint() != null) {
                    l.checkpoint().items().forEach(i -> byId.put(i.id(), i));
                }
                l.problems().forEach(p -> problemKeys.add(p.problem().key()));
            }
        }
        Set<String> usedIds = new HashSet<>(byId.keySet());
        List<Mock.Definition> mocks = new ArrayList<>();
        Set<String> slugs = new HashSet<>();
        for (Path file : listFiles(root.resolve("mocks"))) {
            String name = file.getFileName().toString();
            String at = "mocks/" + name;
            Matcher m = TrackLoader.NUMBERED.matcher(name);
            if (!m.matches() || !m.group(3).equals("yaml")) {
                errors.add(at + ": mock files must be named like 01-mock-slug.yaml");
                continue;
            }
            if (!slugs.add(m.group(2))) {
                errors.add(at + ": duplicate mock slug");
                continue;
            }
            MockFile f = read(file, new TypeReference<MockFile>() { }, errors);
            if (f != null) {
                Mock.Definition d = check(f, m.group(2), Integer.parseInt(m.group(1)), at, trackSlugs, byId, usedIds,
                        problemKeys, errors);
                if (d != null) {
                    mocks.add(d);
                }
            }
        }
        return mocks;
    }

    private Mock.Definition check(MockFile f, String slug, int position, String at, Set<String> trackSlugs,
            Map<String, PracticeItem> byId, Set<String> usedIds, Set<String> problemKeys, List<String> errors) {
        int before = errors.size();
        if (TrackLoader.blank(f.title())) {
            errors.add(at + ": title is required");
        }
        if (f.track() == null || !trackSlugs.contains(f.track())) {
            errors.add(at + ": track must be a track slug from tracks.yaml");
        }
        double negative = f.negative() == null ? 0 : f.negative();
        if (negative < 0 || negative > 1) {
            errors.add(at + ": negative must be between 0 and 1 (the share of a question's marks lost when wrong)");
        }
        List<SectionFile> files = f.sections() == null ? List.of() : f.sections();
        if (files.isEmpty() || files.size() > MAX_SECTIONS) {
            errors.add(at + ": a mock needs 1 to " + MAX_SECTIONS + " sections");
            return null;
        }
        long timedCount = files.stream().filter(s -> s != null && s.minutes() != null).count();
        boolean timed = timedCount == files.size();
        if (timedCount != 0 && !timed) {
            errors.add(at + ": give minutes to every section or to none (then the mock needs minutes)");
        }
        if (timed && f.minutes() != null) {
            errors.add(at + ": with timed sections the mock's minutes are their sum; leave minutes out");
        }
        if (!timed && timedCount == 0 && (f.minutes() == null || f.minutes() < 1 || f.minutes() > 300)) {
            errors.add(at + ": minutes must be between 1 and 300");
        }
        int questions = 0;
        int problems = 0;
        List<Mock.Section> sections = new ArrayList<>();
        for (int i = 0; i < files.size(); i++) {
            SectionFile s = files.get(i);
            String sat = at + " › section " + (i + 1);
            if (s == null || TrackLoader.blank(s.title())) {
                errors.add(sat + ": title is required");
                continue;
            }
            if (s.minutes() != null && (s.minutes() < 1 || s.minutes() > 180)) {
                errors.add(sat + ": minutes must be between 1 and 180");
            }
            List<PracticeItem> items = new ArrayList<>();
            for (JsonNode node : s.items() == null ? List.<JsonNode>of() : s.items()) {
                PracticeItem item = item(node, sat, byId, usedIds, errors);
                if (item != null) {
                    if (items.stream().anyMatch(x -> x.id().equals(item.id()))) {
                        errors.add(sat + " › " + item.id() + ": the same item is listed twice");
                    } else {
                        items.add(item);
                    }
                }
            }
            List<String> probs = s.problems() == null ? List.of() : s.problems();
            for (String p : probs) {
                if (!problemKeys.contains(p)) {
                    errors.add(sat + ": problem " + p + " does not exist (use track/level/slug)");
                }
            }
            if (items.isEmpty() && probs.isEmpty()) {
                errors.add(sat + ": a section needs items or problems");
                continue;
            }
            double marks = s.marks() == null ? items.size() : s.marks();
            if (!items.isEmpty() && marks <= 0) {
                errors.add(sat + ": marks must be positive");
            }
            double problemMarks = s.problemMarks() == null ? 10 : s.problemMarks();
            if (problemMarks <= 0) {
                errors.add(sat + ": problemMarks must be positive");
            }
            int seconds;
            if (s.targetSeconds() != null) {
                seconds = s.targetSeconds();
                if (seconds < 5 || seconds > 600) {
                    errors.add(sat + ": targetSeconds must be between 5 and 600");
                }
            } else {
                seconds = 0; // filled in below, once the timing is known
            }
            questions += items.size();
            problems += probs.size();
            sections.add(new Mock.Section(s.title().strip(), s.minutes(),
                    items.isEmpty() ? 0 : marks / items.size(), seconds, items, List.copyOf(probs), problemMarks));
        }
        if (questions > MAX_QUESTIONS) {
            errors.add(at + ": a mock can have at most " + MAX_QUESTIONS + " questions");
        }
        if (problems > MAX_PROBLEMS) {
            errors.add(at + ": a mock can have at most " + MAX_PROBLEMS + " problems");
        }
        if (errors.size() != before) {
            return null;
        }
        int minutes = timed ? sections.stream().mapToInt(Mock.Section::minutes).sum() : f.minutes();
        int totalQuestions = Math.max(1, questions);
        List<Mock.Section> withTargets = sections.stream().map(s -> s.targetSeconds() > 0 ? s
                : new Mock.Section(s.title(), s.minutes(), s.questionMarks(),
                        defaultTarget(s.minutes() != null ? s.minutes() : minutes,
                                s.minutes() != null ? s.items().size() : totalQuestions),
                        s.items(), s.problems(), s.problemMarks()))
                .toList();
        return new Mock.Definition(slug, position, f.track(), f.title().strip(),
                f.summary() == null ? "" : f.summary().strip(), minutes, negative, timed, withTargets);
    }

    static int defaultTarget(int minutes, int questions) {
        return Math.max(5, Math.min(600, Math.round(minutes * 60f / Math.max(1, questions))));
    }

    static double round(double v) {
        return Math.round(v * 1000) / 1000.0;
    }

    private PracticeItem item(JsonNode node, String at, Map<String, PracticeItem> byId, Set<String> usedIds,
            List<String> errors) {
        if (node == null || !node.isObject()) {
            errors.add(at + ": each item is {ref: item-id} or a full item");
            return null;
        }
        if (node.has("ref")) {
            if (node.size() != 1) {
                errors.add(at + ": a ref item has only ref");
                return null;
            }
            PracticeItem found = byId.get(node.get("ref").asString(""));
            if (found == null) {
                errors.add(at + ": ref " + node.get("ref").asString("") + " is not a practice or checkpoint item");
                return null;
            }
            if (ItemType.FLASHCARD.id().equals(found.type())) {
                errors.add(at + ": ref " + found.id() + " is a flashcard (self-graded), which a mock cannot use");
                return null;
            }
            return found;
        }
        PracticeItem item;
        try {
            item = yaml.treeToValue(node, PracticeItem.class);
        } catch (JacksonException e) {
            errors.add(at + ": " + e.getOriginalMessage());
            return null;
        }
        if (item != null && ItemType.FLASHCARD.id().equals(item.type())) {
            errors.add(at + " › " + item.id() + ": a mock cannot have flashcards (they are self-graded)");
            return null;
        }
        return TrackLoader.checkItem(item, at, usedIds, errors) ? TrackLoader.prepare(item) : null;
    }

    // ---- Speed targets ----

    record SpeedFile(String topic, String label, Integer seconds) {
    }

    /** Targets must name topics that some practice or mock item uses. */
    public List<Mock.SpeedTarget> loadSpeed(Path root, List<TrackData> tracks, List<Mock.Definition> mocks,
            List<String> errors) {
        Path file = root.resolve("speed.yaml");
        if (!Files.isRegularFile(file)) {
            return List.of();
        }
        List<SpeedFile> rows = read(file, new TypeReference<List<SpeedFile>>() { }, errors);
        if (rows == null) {
            return List.of();
        }
        Set<String> topics = new HashSet<>();
        tracks.forEach(t -> t.levels().forEach(l -> l.sets().forEach(s -> s.items()
                .forEach(i -> topics.add(i.mistakeTopic())))));
        mocks.forEach(m -> m.sections().forEach(s -> s.items().forEach(i -> topics.add(i.mistakeTopic()))));
        List<Mock.SpeedTarget> out = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (SpeedFile r : rows) {
            String at = "speed.yaml › " + (r == null ? "?" : r.topic());
            if (r == null || TrackLoader.blank(r.topic()) || !topics.contains(r.topic())) {
                errors.add(at + ": topic must be a topic that some item uses");
                continue;
            }
            if (!seen.add(r.topic())) {
                errors.add(at + ": duplicate topic");
            }
            if (TrackLoader.blank(r.label())) {
                errors.add(at + ": label is required");
            }
            if (r.seconds() == null || r.seconds() < 5 || r.seconds() > 600) {
                errors.add(at + ": seconds must be between 5 and 600");
                continue;
            }
            out.add(new Mock.SpeedTarget(r.topic(), r.label() == null ? r.topic() : r.label().strip(), r.seconds()));
        }
        return out;
    }

    // ---- helpers ----

    private <T> T read(Path file, TypeReference<T> type, List<String> errors) {
        try {
            return yaml.readValue(file.toFile(), type);
        } catch (JacksonException e) {
            errors.add(file + ": " + e.getOriginalMessage());
            return null;
        }
    }

    private static List<Path> listFiles(Path dir) {
        if (!Files.isDirectory(dir)) {
            return List.of();
        }
        try (Stream<Path> s = Files.list(dir)) {
            return s.filter(Files::isRegularFile).filter(p -> !p.getFileName().toString().startsWith(".")).sorted()
                    .toList();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
