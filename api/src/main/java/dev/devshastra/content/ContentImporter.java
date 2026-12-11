package dev.devshastra.content;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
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
 * Replaces all content in the database with the content folder, in one transaction. Readers
 * keep seeing the old content until the transaction commits (PostgreSQL MVCC), so the site
 * never shows a half-imported state.
 */
@Service
public class ContentImporter {

    private static final Logger log = LoggerFactory.getLogger(ContentImporter.class);

    public record ImportReport(int sections, int topics, int questions, int projects, int entries, int tracks,
            int practiceItems, long durationMs) {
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

    private void deleteAll() {
        // Children first. Plain DELETE (not TRUNCATE) so concurrent readers are never blocked.
        for (String table : List.of("entry_doc", "entry", "project_code", "project", "question", "topic_doc", "topic", "section")) {
            jdbc.sql("delete from " + table).update();
        }
    }

    private void store(ContentBundle bundle) {
        int sectionPosition = 0;
        List<Question> allQuestions = new ArrayList<>();
        for (SectionData s : bundle.sections()) {
            Section section = sections.save(new Section(s.slug(), s.title(), s.tagline(), s.icon(), ++sectionPosition));
            for (TopicData t : s.topics()) {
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
                int qPosition = 0;
                for (QuestionData q : t.questions()) {
                    Question question = new Question(topic);
                    question.setKey(q.key());
                    question.setPosition(++qPosition);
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
                    allQuestions.add(question);
                }
            }
        }
        questions.saveAll(allQuestions);

        for (ProjectData p : bundle.projects()) {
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
        List<Entry> allEntries = new ArrayList<>();
        for (EntryData e : bundle.entries()) {
            Entry entry = new Entry(e.kind(), e.slug(), e.title());
            entry.setSummary(e.summary());
            entry.setSectionSlug(e.sectionSlug());
            entry.setStatus(e.status());
            entry.setBodyMdx(e.bodyMdx());
            entry.setRelatedTopics(e.relatedTopics());
            entry.setTags(e.tags());
            entry.setDocs(e.docs().stream().map(d -> new DocLink(d.title(), d.url())).toList());
            allEntries.add(entry);
        }
        entries.saveAll(allEntries);
    }
}
