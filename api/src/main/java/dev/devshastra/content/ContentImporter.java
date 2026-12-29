package dev.devshastra.content;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.locks.ReentrantLock;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import dev.devshastra.cache.ContentChanged;
import dev.devshastra.catalog.DocLink;
import dev.devshastra.catalog.Entry;
import dev.devshastra.catalog.EntryRepository;
import dev.devshastra.catalog.Project;
import dev.devshastra.catalog.ProjectCode;
import dev.devshastra.catalog.ProjectCodeRepository;
import dev.devshastra.catalog.ProjectRepository;
import dev.devshastra.catalog.Question;
import dev.devshastra.catalog.QuestionRepository;
import dev.devshastra.catalog.Section;
import dev.devshastra.catalog.SectionRepository;
import dev.devshastra.catalog.Topic;
import dev.devshastra.catalog.TopicRepository;
import dev.devshastra.common.ApiExceptions;
import dev.devshastra.config.DevShastraProperties;
import dev.devshastra.content.ContentBundle.EntryData;
import dev.devshastra.content.ContentBundle.ProjectData;
import dev.devshastra.content.ContentBundle.QuestionData;
import dev.devshastra.content.ContentBundle.SectionData;
import dev.devshastra.content.ContentBundle.TopicData;
import dev.devshastra.learn.TrackStore;

/**
 * Copies the content folder into the database, in one transaction: either everything replaces what
 * is stored, or only what is new in the folder is added. Readers keep seeing the old content until
 * the transaction commits (PostgreSQL MVCC), so the site never shows a half-imported state.
 */
@Service
public class ContentImporter {

    private static final Logger log = LoggerFactory.getLogger(ContentImporter.class);

    public record ImportReport(int sections, int topics, int questions, int projects, int entries, int tracks,
            int practiceItems, long durationMs) {
    }

    /** Keys of what {@link #addNewFromFolder} added, such as {@code topic:java-core/strings}. */
    public record AddReport(List<String> added) {
    }

    private final ContentLoader loader;
    private final SectionRepository sections;
    private final TopicRepository topics;
    private final QuestionRepository questions;
    private final ProjectRepository projects;
    private final ProjectCodeRepository projectCode;
    private final EntryRepository entries;
    private final JdbcClient jdbc;
    private final TransactionTemplate tx;
    private final ApplicationEventPublisher events;
    private final Path contentDir;
    private final ReentrantLock lock = new ReentrantLock();
    private final TrackStore trackStore;

    public ContentImporter(ContentLoader loader, SectionRepository sections, TopicRepository topics,
            QuestionRepository questions, ProjectRepository projects, ProjectCodeRepository projectCode,
            EntryRepository entries, JdbcClient jdbc, TransactionTemplate tx, ApplicationEventPublisher events, DevShastraProperties props,
            TrackStore trackStore) {
        this.trackStore = trackStore;
        this.loader = loader;
        this.sections = sections;
        this.topics = topics;
        this.questions = questions;
        this.projects = projects;
        this.projectCode = projectCode;
        this.entries = entries;
        this.jdbc = jdbc;
        this.tx = tx;
        this.events = events;
        this.contentDir = Path.of(props.content().dir());
    }

    public boolean databaseIsEmpty() {
        return sections.count() == 0;
    }

    /** Validates the folder first; the database is touched only if every check passes. */
    public ImportReport replaceAllFromFolder() {
        if (!lock.tryLock()) {
            throw new ApiExceptions.Conflict("An import is already running.");
        }
        try {
            long start = System.nanoTime();
            ContentBundle bundle = loader.load(contentDir);
            tx.executeWithoutResult(status -> {
                deleteAll();
                store(bundle);
                jdbc.sql("delete from content_seen").update();
                keys(bundle).forEach(this::markSeen);
                trackStore.replaceAll(bundle.tracks());
                events.publishEvent(ContentChanged.everything());
            });
            long ms = (System.nanoTime() - start) / 1_000_000;
            ImportReport report = new ImportReport(bundle.sections().size(), bundle.topicCount(),
                    bundle.questionCount(), bundle.projects().size(), bundle.entries().size(), bundle.tracks().size(),
                    bundle.practiceItemCount(), ms);
            log.info("Imported content folder {}: {}", contentDir.toAbsolutePath(), report);
            return report;
        } finally {
            lock.unlock();
        }
    }

    /**
     * Adds the sections, topics, projects and entries that appeared in the folder since the last start.
     * Stored content isn't changed (only a section's place, to make room for a new one), and a page that was taken from the folder before and then deleted or
     * renamed in the admin console stays that way.
     */
    public AddReport addNewFromFolder() {
        if (!lock.tryLock()) {
            throw new ApiExceptions.Conflict("An import is already running.");
        }
        try {
            ContentBundle bundle = loader.load(contentDir);
            List<String> added = new ArrayList<>();
            tx.executeWithoutResult(status -> {
                Set<String> seen = new HashSet<>(jdbc.sql("select content_key from content_seen").query(String.class).list());
                addNew(bundle, seen, added);
                if (!added.isEmpty()) {
                    events.publishEvent(ContentChanged.everything());
                }
            });
            if (!added.isEmpty()) {
                log.info("Added new library content from {}: {}", contentDir.toAbsolutePath(), added);
            }
            return new AddReport(List.copyOf(added));
        } finally {
            lock.unlock();
        }
    }

    private void addNew(ContentBundle bundle, Set<String> seen, List<String> added) {
        int position = 0;
        for (SectionData s : bundle.sections()) {
            int at = ++position;
            addOnce(key(s), seen, added, sections.findBySlug(s.slug()).isPresent(), () -> {
                makeRoomAt(at);
                storeSection(s, at);
            });
            Section section = sections.findBySlug(s.slug()).orElse(null);
            for (TopicData t : s.topics()) {
                if (section != null) {
                    addOnce(key(s, t), seen, added, topics.findBySlugs(s.slug(), t.slug()).isPresent(),
                            () -> storeTopic(section, t));
                } else if (!seen.contains(key(s, t))) {
                    log.warn("Not adding {}: the section was deleted or renamed in the admin console", key(s, t));
                }
            }
        }
        for (ProjectData p : bundle.projects()) {
            addOnce(key(p), seen, added, projects.findBySlug(p.slug()).isPresent(), () -> storeProject(p));
        }
        for (EntryData e : bundle.entries()) {
            addOnce(key(e), seen, added, entries.existsByKindAndSlug(e.kind(), e.slug()), () -> storeEntry(e));
        }
    }

    /** A new section takes its place from the folder; the stored ones from there on move down by one. */
    private void makeRoomAt(int position) {
        jdbc.sql("""
                update section set position = position + 1
                where position >= :p and exists (select 1 from section where position = :p)""")
                .param("p", position).update();
    }

    private void addOnce(String key, Set<String> seen, List<String> added, boolean stored, Runnable store) {
        if (seen.contains(key)) {
            return;
        }
        if (!stored) {
            store.run();
            added.add(key);
        }
        markSeen(key);
    }

    private void markSeen(String key) {
        jdbc.sql("insert into content_seen (content_key) values (:key) on conflict do nothing").param("key", key).update();
    }

    private static List<String> keys(ContentBundle bundle) {
        List<String> out = new ArrayList<>();
        for (SectionData s : bundle.sections()) {
            out.add(key(s));
            s.topics().forEach(t -> out.add(key(s, t)));
        }
        bundle.projects().forEach(p -> out.add(key(p)));
        bundle.entries().forEach(e -> out.add(key(e)));
        return out;
    }

    private static String key(SectionData s) {
        return "section:" + s.slug();
    }

    private static String key(SectionData s, TopicData t) {
        return "topic:" + s.slug() + "/" + t.slug();
    }

    private static String key(ProjectData p) {
        return "project:" + p.slug();
    }

    private static String key(EntryData e) {
        return "entry:" + e.kind().path() + "/" + e.slug();
    }

    private void deleteAll() {
        // Children first. Plain DELETE (not TRUNCATE) so concurrent readers are never blocked.
        for (String table : List.of("entry_doc", "entry", "project_code", "project", "question", "topic_doc", "topic", "section")) {
            jdbc.sql("delete from " + table).update();
        }
    }

    private void store(ContentBundle bundle) {
        int position = 0;
        for (SectionData s : bundle.sections()) {
            Section section = storeSection(s, ++position);
            s.topics().forEach(t -> storeTopic(section, t));
        }
        bundle.projects().forEach(this::storeProject);
        bundle.entries().forEach(this::storeEntry);
    }

    private Section storeSection(SectionData s, int position) {
        return sections.save(new Section(s.slug(), s.title(), s.tagline(), s.icon(), position));
    }

    private void storeTopic(Section section, TopicData t) {
        Topic topic = new Topic(section, t.slug(), t.title(), t.position());
        topic.setSummary(t.summary());
        topic.setReadMinutes(t.readMinutes());
        topic.setStatus(t.status());
        topic.setLessonMdx(t.lessonMdx());
        topic.setCheatsheetMdx(t.cheatsheetMdx());
        topic.setPrerequisites(t.prerequisites());
        topic.setTags(t.tags());
        topic.setDocs(t.docs().stream().map(d -> new DocLink(d.title(), d.url())).toList());
        topics.save(topic);
        int position = 0;
        List<Question> all = new ArrayList<>();
        for (QuestionData q : t.questions()) {
            Question question = new Question(topic);
            question.setKey(q.key());
            question.setPosition(++position);
            question.setLevel(q.level());
            question.setType(q.type());
            question.setQuestion(q.question());
            question.setShortAnswer(q.shortAnswer());
            question.setAnswer(q.answer());
            question.setCode(q.code());
            question.setCodeLang(q.codeLang());
            question.setFollowUps(q.followUps());
            question.setMistakes(q.mistakes());
            question.setDocsUrl(q.docsUrl());
            question.setTags(q.tags());
            all.add(question);
        }
        questions.saveAll(all);
    }

    private void storeProject(ProjectData p) {
        Project project = new Project(p.slug(), p.title());
        project.setSummary(p.summary());
        project.setKind(p.kind());
        project.setLevel(p.level());
        project.setStatus(p.status());
        project.setSectionSlug(p.sectionSlug());
        project.setRelatedTopics(p.relatedTopics());
        project.setTags(p.tags());
        project.setStack(p.stack());
        project.setScaleTarget(p.scaleTarget());
        project.setReadmeMdx(p.readmeMdx());
        projects.saveAndFlush(project);
        if (p.codeZip() != null) {
            projectCode.save(new ProjectCode(project.getId(), p.codeZip(), ProjectZips.sha256(p.codeZip())));
        }
    }

    private void storeEntry(EntryData e) {
        Entry entry = new Entry(e.kind(), e.slug(), e.title());
        entry.setSummary(e.summary());
        entry.setSectionSlug(e.sectionSlug());
        entry.setStatus(e.status());
        entry.setBodyMdx(e.bodyMdx());
        entry.setRelatedTopics(e.relatedTopics());
        entry.setTags(e.tags());
        entry.setDocs(e.docs().stream().map(d -> new DocLink(d.title(), d.url())).toList());
        entries.save(entry);
    }
}
