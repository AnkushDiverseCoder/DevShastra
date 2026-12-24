package dev.devshastra.content;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import com.fasterxml.jackson.annotation.Nulls;

import org.springframework.stereotype.Component;

import dev.devshastra.catalog.ContentStatus;
import dev.devshastra.catalog.DocLink;
import dev.devshastra.catalog.EntryKind;
import dev.devshastra.catalog.Level;
import dev.devshastra.catalog.LevelCounts;
import dev.devshastra.catalog.ProjectKind;
import dev.devshastra.catalog.QualityRules;
import dev.devshastra.catalog.QuestionType;
import dev.devshastra.common.Slugs;
import dev.devshastra.content.ContentBundle.DocData;
import dev.devshastra.content.ContentBundle.EntryData;
import dev.devshastra.content.ContentBundle.ProjectData;
import dev.devshastra.content.ContentBundle.QuestionData;
import dev.devshastra.content.ContentBundle.SectionData;
import dev.devshastra.content.ContentBundle.TopicData;
import dev.devshastra.content.ContentFiles.DocFile;
import dev.devshastra.content.ContentFiles.EntryFile;
import dev.devshastra.content.ContentFiles.ProjectFile;
import dev.devshastra.content.ContentFiles.QuestionFile;
import dev.devshastra.content.ContentFiles.SectionFile;
import dev.devshastra.content.ContentFiles.TopicMetaFile;
import dev.devshastra.learn.TrackBundle.TrackData;
import dev.devshastra.learn.MockLoader;
import dev.devshastra.learn.TrackLoader;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.dataformat.yaml.YAMLMapper;

/**
 * Reads the content folder into a {@link ContentBundle}. It collects every problem it finds
 * and fails once with the full list, so nothing half-valid is ever stored.
 */
@Component
public class ContentLoader {

    private static final Pattern TOPIC_DIR = Pattern.compile("^(\\d{2,3})-([a-z0-9]+(?:-[a-z0-9]+)*)$");

    private final YAMLMapper yaml = YAMLMapper.builder()
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .changeDefaultNullHandling(h -> h.withContentNulls(Nulls.FAIL)) // an unquoted null in a list is a mistake
            .build();

    private final TrackLoader trackLoader;
    private final MockLoader mockLoader;

    public ContentLoader(TrackLoader trackLoader, MockLoader mockLoader) {
        this.mockLoader = mockLoader;
        this.trackLoader = trackLoader;
    }

    public ContentBundle load(Path root) {
        List<String> errors = new ArrayList<>();
        if (!Files.isDirectory(root)) {
            throw new ContentValidationException(List.of("Content folder not found: " + root.toAbsolutePath()));
        }

        List<SectionFile> sectionFiles = readYaml(root.resolve("sections.yaml"), new TypeReference<>() { }, errors);
        if (sectionFiles == null) {
            throw new ContentValidationException(errors);
        }

        List<String> incomplete = new ArrayList<>(); // QualityRules: reported, never a reason to refuse an import
        List<SectionData> sections = new ArrayList<>();
        Set<String> sectionSlugs = new HashSet<>();
        for (SectionFile s : sectionFiles) {
            String where = "sections.yaml › " + s.slug();
            if (!Slugs.isSlug(s.slug())) {
                errors.add(where + ": slug must be lowercase words joined by hyphens");
                continue;
            }
            if (Slugs.RESERVED_SECTION_SLUGS.contains(s.slug())) {
                errors.add(where + ": '" + s.slug() + "' is used by the site itself; pick another slug");
                continue;
            }
            if (!sectionSlugs.add(s.slug())) {
                errors.add(where + ": duplicate section slug");
                continue;
            }
            if (blank(s.title())) {
                errors.add(where + ": title is required");
            }
            List<TopicData> topics = loadTopics(root.resolve(s.slug()), s.slug(), errors, incomplete);
            sections.add(new SectionData(s.slug(), nz(s.title()), nz(s.tagline()),
                    blank(s.icon()) ? "book" : s.icon(), topics));
        }

        checkUnlistedFolders(root, sectionSlugs, errors);
        List<ProjectData> projects = loadProjects(root.resolve("projects"), errors, incomplete);
        List<EntryData> entries = loadEntries(root.resolve("library"), errors, incomplete);
        checkReferences(sections, projects, entries, errors);
        Set<String> topicKeys = new HashSet<>();
        sections.forEach(s -> s.topics().forEach(t -> topicKeys.add(s.slug() + "/" + t.slug())));
        List<TrackData> tracks = trackLoader.load(root, topicKeys, errors);
        trackLoader.loadTargets(root, tracks, errors); // validated here; TrackSync stores them
        var mocks = mockLoader.load(root, tracks, errors);
        mockLoader.loadSpeed(root, tracks, mocks, errors);

        if (!errors.isEmpty()) {
            throw new ContentValidationException(errors);
        }
        return new ContentBundle(sections, projects, entries, tracks, List.copyOf(incomplete));
    }

    private List<TopicData> loadTopics(Path sectionDir, String sectionSlug, List<String> errors,
            List<String> incomplete) {
        if (!Files.isDirectory(sectionDir)) {
            return List.of();
        }
        List<TopicData> topics = new ArrayList<>();
        Set<String> slugs = new HashSet<>();
        for (Path dir : listDirs(sectionDir)) {
            String name = dir.getFileName().toString();
            Matcher m = TOPIC_DIR.matcher(name);
            String where = sectionSlug + "/" + name;
            if (!m.matches()) {
                errors.add(where + ": topic folder must be named like 01-topic-slug");
                continue;
            }
            int position = Integer.parseInt(m.group(1));
            String slug = m.group(2);
            if (!slugs.add(slug)) {
                errors.add(where + ": duplicate topic slug '" + slug + "'");
                continue;
            }
            TopicData topic = loadTopic(dir, where, slug, position, errors, incomplete);
            if (topic != null) {
                topics.add(topic);
            }
        }
        return topics;
    }

    private TopicData loadTopic(Path dir, String where, String slug, int position, List<String> errors,
            List<String> incomplete) {
        int before = errors.size();
        TopicMetaFile meta = readYaml(dir.resolve("meta.yaml"), new TypeReference<>() { }, errors);
        if (meta == null) {
            return null;
        }
        if (blank(meta.title())) {
            errors.add(where + "/meta.yaml: title is required");
        }
        if (blank(meta.summary())) {
            errors.add(where + "/meta.yaml: summary is required");
        }
        ContentStatus status = parseEnum(ContentStatus.class, meta.status() == null ? "published" : meta.status(),
                where + "/meta.yaml: status", errors);

        List<DocData> docs = new ArrayList<>();
        for (DocFile d : list(meta.docs())) {
            if (blank(d.title()) || !QualityRules.isDocsUrl(d.url())) {
                errors.add(where + "/meta.yaml: every doc needs a title and an https url");
            } else {
                docs.add(new DocData(d.title().strip(), d.url().strip()));
            }
        }
        for (String p : list(meta.prerequisites())) {
            if (!Slugs.isTopicKey(p)) {
                errors.add(where + "/meta.yaml: prerequisite '" + p + "' must look like section-slug/topic-slug");
            }
        }

        String lesson = readText(dir.resolve("lesson.mdx"), true, where, errors);
        String cheatsheet = readText(dir.resolve("cheatsheet.mdx"), false, where, errors);

        List<QuestionData> questions = new ArrayList<>();
        Path questionsFile = dir.resolve("questions.yaml");
        if (Files.exists(questionsFile)) {
            List<QuestionFile> files = readYaml(questionsFile, new TypeReference<>() { }, errors);
            Set<String> keys = new HashSet<>();
            for (QuestionFile q : list(files)) {
                QuestionData data = toQuestion(q, where + "/questions.yaml", keys, errors);
                if (data != null) {
                    questions.add(data);
                }
            }
        }

        if (status == ContentStatus.PUBLISHED && errors.size() == before) {
            LevelCounts counts = new LevelCounts(
                    questions.stream().filter(q -> q.level() == Level.MEDIUM).count(),
                    questions.stream().filter(q -> q.level() == Level.HARD).count(),
                    questions.stream().filter(q -> q.level() == Level.ADVANCED).count());
            List<DocLink> links = docs.stream().map(d -> new DocLink(d.title(), d.url())).toList();
            for (String issue : QualityRules.checkTopic(lesson, cheatsheet, links, counts)) {
                incomplete.add(where + ": " + issue);
            }
        }

        int readMinutes = meta.readMinutes() == null ? 10 : meta.readMinutes();
        return new TopicData(slug, position, nz(meta.title()), nz(meta.summary()), readMinutes, status, lesson,
                cheatsheet, list(meta.prerequisites()), docs, list(meta.tags()), questions);
    }

    private QuestionData toQuestion(QuestionFile q, String where, Set<String> keys, List<String> errors) {
        String at = where + " › " + q.id();
        if (!Slugs.isSlug(q.id())) {
            errors.add(at + ": id must be lowercase words joined by hyphens");
            return null;
        }
        if (!keys.add(q.id())) {
            errors.add(at + ": duplicate question id");
            return null;
        }
        Level level = parseEnum(Level.class, q.level(), at + ": level", errors);
        QuestionType type = parseEnum(QuestionType.class, q.type(), at + ": type", errors);
        if (blank(q.question())) {
            errors.add(at + ": question is required");
        }
        if (blank(q.shortAnswer())) {
            errors.add(at + ": short answer is required");
        }
        if (blank(q.answer())) {
            errors.add(at + ": answer is required");
        }
        if (!QualityRules.isDocsUrl(q.docs())) {
            errors.add(at + ": docs must be an https link to official documentation");
        }
        if (!blank(q.code()) && blank(q.codeLang())) {
            errors.add(at + ": codeLang is required when code is given");
        }
        if (level == null || type == null) {
            return null;
        }
        return new QuestionData(q.id(), level, type, nz(q.question()).strip(), nz(q.shortAnswer()).strip(),
                nz(q.answer()).strip(), stripTrailing(q.code()), nz(q.codeLang()), list(q.followUps()),
                list(q.mistakes()), nz(q.docs()).strip(), list(q.tags()));
    }

    private List<ProjectData> loadProjects(Path projectsDir, List<String> errors,
            List<String> incomplete) {
        if (!Files.isDirectory(projectsDir)) {
            return List.of();
        }
        List<ProjectData> projects = new ArrayList<>();
        for (Path dir : listDirs(projectsDir)) {
            String slug = dir.getFileName().toString();
            String where = "projects/" + slug;
            if (!Slugs.isSlug(slug)) {
                errors.add(where + ": folder name must be a slug");
                continue;
            }
            ProjectFile p = readYaml(dir.resolve("project.yaml"), new TypeReference<>() { }, errors);
            if (p == null) {
                continue;
            }
            if (blank(p.title())) {
                errors.add(where + "/project.yaml: title is required");
            }
            ProjectKind kind = parseEnum(ProjectKind.class, p.kind() == null ? "project" : p.kind(),
                    where + ": kind", errors);
            Level level = parseEnum(Level.class, p.level() == null ? "hard" : p.level(), where + ": level", errors);
            ContentStatus status = parseEnum(ContentStatus.class, p.status() == null ? "published" : p.status(),
                    where + ": status", errors);
            String readme = readText(dir.resolve("README.mdx"), true, where, errors);
            Path code = dir.resolve("code");
            byte[] zip = Files.isDirectory(code) ? ProjectZips.fromDirectory(code, slug) : null;
            if (status == ContentStatus.PUBLISHED) {
                for (String issue : QualityRules.checkProject(p.summary(), readme, zip != null, list(p.tags()))) {
                    incomplete.add(where + ": " + issue);
                }
            }
            projects.add(new ProjectData(slug, nz(p.title()), nz(p.summary()), kind, level, status, p.section(),
                    list(p.topics()), list(p.tags()), list(p.stack()), nz(p.scaleTarget()), readme, zip));
        }
        return projects;
    }

    private List<EntryData> loadEntries(Path libraryDir, List<String> errors,
            List<String> incomplete) {
        if (!Files.isDirectory(libraryDir)) {
            return List.of();
        }
        List<EntryData> entries = new ArrayList<>();
        for (Path kindDir : listDirs(libraryDir)) {
            String kindName = kindDir.getFileName().toString();
            EntryKind kind = EntryKind.parse(kindName).filter(k -> k.path().equals(kindName)).orElse(null);
            if (kind == null) {
                errors.add("library/" + kindName + ": unknown library; use one of "
                        + Arrays.stream(EntryKind.values()).map(EntryKind::path).toList());
                continue;
            }
            for (Path dir : listDirs(kindDir)) {
                String slug = dir.getFileName().toString();
                String where = "library/" + kindName + "/" + slug;
                if (!Slugs.isSlug(slug)) {
                    errors.add(where + ": folder name must be a slug");
                    continue;
                }
                int before = errors.size();
                EntryFile e = readYaml(dir.resolve("entry.yaml"), new TypeReference<>() { }, errors);
                if (e == null) {
                    continue;
                }
                if (blank(e.title())) {
                    errors.add(where + "/entry.yaml: title is required");
                }
                ContentStatus status = parseEnum(ContentStatus.class, e.status() == null ? "published" : e.status(),
                        where + ": status", errors);
                List<DocData> docs = new ArrayList<>();
                for (DocFile d : list(e.docs())) {
                    if (blank(d.title()) || !QualityRules.isDocsUrl(d.url())) {
                        errors.add(where + "/entry.yaml: every doc needs a title and an https url");
                    } else {
                        docs.add(new DocData(d.title().strip(), d.url().strip()));
                    }
                }
                for (String t : list(e.topics())) {
                    if (!Slugs.isTopicKey(t)) {
                        errors.add(where + "/entry.yaml: topic '" + t + "' must look like section-slug/topic-slug");
                    }
                }
                String body = readText(dir.resolve("body.mdx"), true, where, errors);
                if (status == ContentStatus.PUBLISHED && errors.size() == before) {
                    List<DocLink> links = docs.stream().map(d -> new DocLink(d.title(), d.url())).toList();
                    for (String issue : QualityRules.checkEntry(kind, e.summary(), body, links)) {
                        incomplete.add(where + ": " + issue);
                    }
                }
                entries.add(new EntryData(kind, slug, nz(e.title()), nz(e.summary()), blankToNull(e.section()),
                        status, body, list(e.topics()), list(e.tags()), docs));
            }
        }
        return entries;
    }

    private void checkReferences(List<SectionData> sections, List<ProjectData> projects, List<EntryData> entries,
            List<String> errors) {
        Set<String> topicKeys = new HashSet<>();
        for (SectionData s : sections) {
            for (TopicData t : s.topics()) {
                topicKeys.add(s.slug() + "/" + t.slug());
            }
        }
        for (SectionData s : sections) {
            for (TopicData t : s.topics()) {
                for (String p : t.prerequisites()) {
                    if (Slugs.isTopicKey(p) && !topicKeys.contains(p)) {
                        errors.add(s.slug() + "/" + t.slug() + ": prerequisite '" + p + "' does not exist");
                    }
                }
            }
        }
        for (ProjectData p : projects) {
            for (String key : p.relatedTopics()) {
                if (!topicKeys.contains(key)) {
                    errors.add("projects/" + p.slug() + ": related topic '" + key + "' does not exist");
                }
            }
        }
        Set<String> sectionSlugs = new HashSet<>();
        sections.forEach(s -> sectionSlugs.add(s.slug()));
        for (EntryData e : entries) {
            String where = "library/" + e.kind().path() + "/" + e.slug();
            if (e.sectionSlug() != null && !sectionSlugs.contains(e.sectionSlug())) {
                errors.add(where + ": section '" + e.sectionSlug() + "' does not exist");
            }
            for (String key : e.relatedTopics()) {
                if (Slugs.isTopicKey(key) && !topicKeys.contains(key)) {
                    errors.add(where + ": topic '" + key + "' does not exist");
                }
            }
        }
    }

    private void checkUnlistedFolders(Path root, Set<String> sectionSlugs, List<String> errors) {
        for (Path dir : listDirs(root)) {
            String name = dir.getFileName().toString();
            if (!name.equals("projects") && !name.equals("library") && !name.equals("tracks") && !name.equals("mocks")
                    && !name.startsWith(".")
                    && !sectionSlugs.contains(name)) {
                errors.add(name + "/: folder is not listed in sections.yaml");
            }
        }
    }

    private <T> T readYaml(Path file, TypeReference<T> type, List<String> errors) {
        if (!Files.isRegularFile(file)) {
            errors.add(file.getFileName() + " is missing in " + file.getParent());
            return null;
        }
        try {
            return yaml.readValue(file.toFile(), type);
        } catch (JacksonException e) {
            errors.add(file + ": " + e.getOriginalMessage());
            return null;
        }
    }

    private static String readText(Path file, boolean required, String where, List<String> errors) {
        if (!Files.isRegularFile(file)) {
            if (required) {
                errors.add(where + ": " + file.getFileName() + " is missing");
            }
            return "";
        }
        try {
            return Files.readString(file, StandardCharsets.UTF_8).strip();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static List<Path> listDirs(Path dir) {
        try (Stream<Path> s = Files.list(dir)) {
            return s.filter(Files::isDirectory).sorted().toList();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static <E extends Enum<E>> E parseEnum(Class<E> type, String value, String where, List<String> errors) {
        if (blank(value)) {
            errors.add(where + " is required");
            return null;
        }
        try {
            return Enum.valueOf(type, value.strip().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            errors.add(where + " '" + value + "' is not one of " + List.of(type.getEnumConstants()).toString()
                    .toLowerCase(Locale.ROOT));
            return null;
        }
    }

    private static <T> List<T> list(List<T> value) {
        return value == null ? List.of() : value;
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.strip();
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }

    private static String stripTrailing(String s) {
        return s == null ? "" : s.stripTrailing();
    }
}
