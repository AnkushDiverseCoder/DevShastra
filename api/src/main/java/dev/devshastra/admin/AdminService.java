package dev.devshastra.admin;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.devshastra.admin.AdminDtos.AdminEntry;
import dev.devshastra.admin.AdminDtos.AdminEntrySummary;
import dev.devshastra.admin.AdminDtos.AdminProject;
import dev.devshastra.admin.AdminDtos.EntryForm;
import dev.devshastra.admin.AdminDtos.AdminQuestion;
import dev.devshastra.admin.AdminDtos.AdminSection;
import dev.devshastra.admin.AdminDtos.AdminTopic;
import dev.devshastra.admin.AdminDtos.AdminTopicIssue;
import dev.devshastra.admin.AdminDtos.AdminTopicSummary;
import dev.devshastra.admin.AdminDtos.DocLinkForm;
import dev.devshastra.admin.AdminDtos.Overview;
import dev.devshastra.admin.AdminDtos.ProjectForm;
import dev.devshastra.admin.AdminDtos.QuestionForm;
import dev.devshastra.admin.AdminDtos.SectionForm;
import dev.devshastra.admin.AdminDtos.TopicForm;
import dev.devshastra.cache.ContentChanged;
import dev.devshastra.catalog.ContentStatus;
import dev.devshastra.catalog.DocLink;
import dev.devshastra.catalog.Entry;
import dev.devshastra.catalog.EntryKind;
import dev.devshastra.catalog.EntryRepository;
import dev.devshastra.catalog.Level;
import dev.devshastra.catalog.LevelCounts;
import dev.devshastra.catalog.Project;
import dev.devshastra.catalog.ProjectCode;
import dev.devshastra.catalog.ProjectKind;
import dev.devshastra.catalog.ProjectCodeRepository;
import dev.devshastra.catalog.ProjectRepository;
import dev.devshastra.catalog.QualityRules;
import dev.devshastra.catalog.Question;
import dev.devshastra.catalog.QuestionRepository;
import dev.devshastra.catalog.QuestionType;
import dev.devshastra.catalog.Repositories.CodeInfo;
import dev.devshastra.catalog.Repositories.IdCount;
import dev.devshastra.catalog.Section;
import dev.devshastra.catalog.SectionRepository;
import dev.devshastra.catalog.Topic;
import dev.devshastra.catalog.TopicRepository;
import dev.devshastra.common.ApiExceptions;
import dev.devshastra.common.Slugs;
import dev.devshastra.common.ApiExceptions.BadRequest;
import dev.devshastra.common.ApiExceptions.Conflict;
import dev.devshastra.common.ApiExceptions.QualityRuleViolation;
import dev.devshastra.content.ProjectZips;

/**
 * Every admin change goes through here. Each method is one transaction; after it commits, a
 * {@link ContentChanged} event refreshes exactly the affected pages in the web cache.
 * Published content must keep passing {@link QualityRules}: a change that would break a rule
 * is rejected and rolled back.
 */
@Service
@Transactional
public class AdminService {

    private final SectionRepository sections;
    private final TopicRepository topics;
    private final QuestionRepository questions;
    private final ProjectRepository projects;
    private final ProjectCodeRepository projectCode;
    private final EntryRepository entries;
    private final JdbcClient jdbc;
    private final ApplicationEventPublisher events;

    public AdminService(SectionRepository sections, TopicRepository topics, QuestionRepository questions,
            ProjectRepository projects, ProjectCodeRepository projectCode, EntryRepository entries, JdbcClient jdbc,
            ApplicationEventPublisher events) {
        this.sections = sections;
        this.topics = topics;
        this.questions = questions;
        this.projects = projects;
        this.projectCode = projectCode;
        this.entries = entries;
        this.jdbc = jdbc;
        this.events = events;
    }

    // =====================================================================================
    // Dashboard
    // =====================================================================================

    @Transactional(readOnly = true)
    public Overview overview() {
        List<Topic> all = topics.findAllOrdered();
        Map<Long, LevelCounts> counts = LevelCounts.byTopic(questions.countAll());
        List<AdminTopicIssue> needingWork = new ArrayList<>();
        long published = 0;
        long questionTotal = 0;
        for (Topic t : all) {
            LevelCounts c = counts.getOrDefault(t.getId(), LevelCounts.NONE);
            questionTotal += c.total();
            if (t.getStatus() == ContentStatus.PUBLISHED) {
                published++;
            }
            List<String> issues = issues(t, c);
            if (!issues.isEmpty()) {
                needingWork.add(new AdminTopicIssue(t.getId(), t.getSection().getSlug(), t.getSlug(), t.getTitle(),
                        t.getStatus().name(), c, issues));
            }
        }
        List<Project> allProjects = projects.findAllByOrderByTitleAsc();
        long publishedProjects = allProjects.stream().filter(p -> p.getStatus() == ContentStatus.PUBLISHED).count();
        return new Overview(sections.count(), all.size(), published, all.size() - published, questionTotal,
                allProjects.size(), publishedProjects, needingWork, entries.count(),
                entries.countByStatus(ContentStatus.PUBLISHED));
    }

    // =====================================================================================
    // Sections
    // =====================================================================================

    @Transactional(readOnly = true)
    public List<AdminSection> listSections() {
        Map<Long, Long> counts = topics.countPerSection(List.of(ContentStatus.values())).stream()
                .collect(Collectors.toMap(IdCount::id, IdCount::count));
        return sections.findAllByOrderByPositionAsc().stream()
                .map(s -> toAdmin(s, counts.getOrDefault(s.getId(), 0L)))
                .toList();
    }

    public AdminSection createSection(SectionForm form) {
        requireFreeSectionSlug(form.slug());
        if (sections.findBySlug(form.slug()).isPresent()) {
            throw new Conflict("A section with slug '" + form.slug() + "' already exists.");
        }
        Section s = sections.save(new Section(form.slug(), form.title(), nz(form.tagline()), icon(form.icon()),
                form.position()));
        events.publishEvent(ContentChanged.builder().sections().section(s.getSlug()).sitemap().build());
        return toAdmin(s, 0);
    }

    public AdminSection updateSection(Long id, SectionForm form) {
        Section s = sections.findById(id).orElseThrow(() -> ApiExceptions.notFound("Section"));
        checkVersion(form.version(), s.getVersion());
        String oldSlug = s.getSlug();
        requireFreeSectionSlug(form.slug());
        if (!oldSlug.equals(form.slug()) && sections.findBySlug(form.slug()).isPresent()) {
            throw new Conflict("A section with slug '" + form.slug() + "' already exists.");
        }
        s.update(form.slug(), form.title(), nz(form.tagline()), icon(form.icon()), form.position());
        sections.flush();
        if (!oldSlug.equals(form.slug())) {
            renameTopicKeys(oldSlug + "/", form.slug() + "/");
            for (String table : List.of("project", "entry")) {
                jdbc.sql("update " + table + " set section_slug = :new where section_slug = :old")
                        .param("new", form.slug()).param("old", oldSlug).update();
            }
            // Every URL in the section changed: refresh the whole site.
            events.publishEvent(ContentChanged.everything());
        } else {
            events.publishEvent(ContentChanged.builder().sections().section(s.getSlug()).build());
        }
        long count = topics.findBySectionIdOrderByPositionAsc(id).size();
        return toAdmin(s, count);
    }

    public void deleteSection(Long id) {
        Section s = sections.findById(id).orElseThrow(() -> ApiExceptions.notFound("Section"));
        if (!topics.findBySectionIdOrderByPositionAsc(id).isEmpty()) {
            throw new Conflict("Delete or move this section's topics first.");
        }
        sections.delete(s);
        events.publishEvent(ContentChanged.builder().sections().section(s.getSlug()).sitemap().build());
    }

    // =====================================================================================
    // Topics
    // =====================================================================================

    @Transactional(readOnly = true)
    public List<AdminTopicSummary> listTopics(Long sectionId) {
        sections.findById(sectionId).orElseThrow(() -> ApiExceptions.notFound("Section"));
        Map<Long, LevelCounts> counts = LevelCounts.byTopic(questions.countBySection(sectionId));
        return topics.findBySectionIdOrderByPositionAsc(sectionId).stream()
                .map(t -> {
                    LevelCounts c = counts.getOrDefault(t.getId(), LevelCounts.NONE);
                    return new AdminTopicSummary(t.getId(), t.getSlug(), t.getTitle(), t.getPosition(),
                            t.getStatus().name(), c, issues(t, c), t.getUpdatedAt());
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public AdminTopic getTopic(Long id) {
        Topic t = topic(id);
        return toAdmin(t, counts(t));
    }

    public AdminTopic createTopic(Long sectionId, TopicForm form) {
        Section section = sections.findById(sectionId).orElseThrow(() -> ApiExceptions.notFound("Section"));
        if (topics.findBySlugs(section.getSlug(), form.slug()).isPresent()) {
            throw new Conflict("This section already has a topic with slug '" + form.slug() + "'.");
        }
        Topic t = new Topic(section, form.slug(), form.title(), form.position());
        apply(t, form);
        topics.save(t);
        events.publishEvent(ContentChanged.builder().sections().section(section.getSlug())
                .topic(section.getSlug(), t.getSlug()).sitemap().build());
        return toAdmin(t, LevelCounts.NONE);
    }

    public AdminTopic updateTopic(Long id, TopicForm form) {
        Topic t = topic(id);
        checkVersion(form.version(), t.getVersion());
        String sectionSlug = t.getSection().getSlug();
        String oldSlug = t.getSlug();
        if (!oldSlug.equals(form.slug()) && topics.findBySlugs(sectionSlug, form.slug()).isPresent()) {
            throw new Conflict("This section already has a topic with slug '" + form.slug() + "'.");
        }
        t.setSlug(form.slug());
        t.setTitle(form.title());
        t.setPosition(form.position());
        apply(t, form);
        LevelCounts c = counts(t);
        requireQuality(t, c);
        topics.flush();

        ContentChanged.Builder change = ContentChanged.builder().sections().section(sectionSlug)
                .topic(sectionSlug, oldSlug).topic(sectionSlug, t.getSlug());
        if (!oldSlug.equals(t.getSlug())) {
            renameTopicKeys(sectionSlug + "/" + oldSlug, sectionSlug + "/" + t.getSlug());
            change.sitemap().projects();
        }
        neighbours(t).forEach(n -> change.topic(sectionSlug, n.getSlug()));
        events.publishEvent(change.build());
        return toAdmin(t, c);
    }

    public AdminTopic setTopicStatus(Long id, String status) {
        Topic t = topic(id);
        ContentStatus target = parse(ContentStatus.class, status, "status");
        LevelCounts c = counts(t);
        if (target == ContentStatus.PUBLISHED) {
            List<String> issues = issues(t, c, true);
            if (!issues.isEmpty()) {
                throw new QualityRuleViolation("This topic is not ready to publish.", issues);
            }
        }
        t.setStatus(target);
        topics.flush();
        String s = t.getSection().getSlug();
        ContentChanged.Builder change = ContentChanged.builder().sections().section(s).topic(s, t.getSlug())
                .sitemap().projects();
        neighbours(t).forEach(n -> change.topic(s, n.getSlug()));
        events.publishEvent(change.build());
        return toAdmin(t, c);
    }

    public void deleteTopic(Long id) {
        Topic t = topic(id);
        if (t.getStatus() == ContentStatus.PUBLISHED) {
            throw new Conflict("Unpublish the topic before deleting it.");
        }
        String s = t.getSection().getSlug();
        ContentChanged.Builder change = ContentChanged.builder().sections().section(s).topic(s, t.getSlug()).sitemap();
        neighbours(t).forEach(n -> change.topic(s, n.getSlug()));
        topics.delete(t);
        events.publishEvent(change.build());
    }

    // =====================================================================================
    // Questions
    // =====================================================================================

    @Transactional(readOnly = true)
    public List<AdminQuestion> listQuestions(Long topicId) {
        topic(topicId);
        return questions.findByTopicIdOrderByPositionAsc(topicId).stream().map(AdminService::toAdmin).toList();
    }

    public AdminQuestion createQuestion(Long topicId, QuestionForm form) {
        Topic t = topic(topicId);
        if (questions.existsByTopicIdAndKey(topicId, form.key())) {
            throw new Conflict("This topic already has a question with key '" + form.key() + "'.");
        }
        Question q = new Question(t);
        q.setPosition(form.position() == null ? questions.maxPosition(topicId) + 1 : form.position());
        apply(q, form);
        questions.save(q);
        questions.flush();
        requireQuality(t, counts(t));
        publishTopicChange(t);
        return toAdmin(q);
    }

    public AdminQuestion updateQuestion(Long id, QuestionForm form) {
        Question q = questions.findById(id).orElseThrow(() -> ApiExceptions.notFound("Question"));
        checkVersion(form.version(), q.getVersion());
        Topic t = q.getTopic();
        if (!q.getKey().equals(form.key()) && questions.existsByTopicIdAndKey(t.getId(), form.key())) {
            throw new Conflict("This topic already has a question with key '" + form.key() + "'.");
        }
        if (form.position() != null) {
            q.setPosition(form.position());
        }
        apply(q, form);
        questions.flush();
        requireQuality(t, counts(t));
        publishTopicChange(t);
        return toAdmin(q);
    }

    public void deleteQuestion(Long id) {
        Question q = questions.findById(id).orElseThrow(() -> ApiExceptions.notFound("Question"));
        Topic t = q.getTopic();
        questions.delete(q);
        questions.flush();
        requireQuality(t, counts(t));
        publishTopicChange(t);
    }

    // =====================================================================================
    // Projects
    // =====================================================================================

    @Transactional(readOnly = true)
    public List<AdminProject> listProjects() {
        List<Project> all = projects.findAllByOrderByTitleAsc();
        Map<Long, CodeInfo> code = projectCode.findInfo(all.stream().map(Project::getId).toList()).stream()
                .collect(Collectors.toMap(CodeInfo::projectId, c -> c));
        return all.stream().map(p -> toAdmin(p, code.get(p.getId()))).toList();
    }

    @Transactional(readOnly = true)
    public AdminProject getProject(Long id) {
        Project p = project(id);
        return toAdmin(p, codeInfo(p));
    }

    public AdminProject createProject(ProjectForm form) {
        if (projects.findBySlug(form.slug()).isPresent()) {
            throw new Conflict("A project with slug '" + form.slug() + "' already exists.");
        }
        Project p = new Project(form.slug(), form.title());
        apply(p, form);
        projects.save(p);
        events.publishEvent(projectChange(p, List.of()).build());
        return toAdmin(p, null);
    }

    public AdminProject updateProject(Long id, ProjectForm form) {
        Project p = project(id);
        checkVersion(form.version(), p.getVersion());
        String oldSlug = p.getSlug();
        if (!oldSlug.equals(form.slug()) && projects.findBySlug(form.slug()).isPresent()) {
            throw new Conflict("A project with slug '" + form.slug() + "' already exists.");
        }
        List<String> oldTopics = List.copyOf(p.getRelatedTopics());
        p.setSlug(form.slug());
        apply(p, form);
        CodeInfo code = codeInfo(p);
        if (p.getStatus() == ContentStatus.PUBLISHED) {
            requireProjectQuality(p, code != null);
        }
        projects.flush();
        ContentChanged.Builder change = projectChange(p, oldTopics).project(oldSlug);
        events.publishEvent(change.build());
        return toAdmin(p, code);
    }

    public AdminProject setProjectStatus(Long id, String status) {
        Project p = project(id);
        ContentStatus target = parse(ContentStatus.class, status, "status");
        CodeInfo code = codeInfo(p);
        if (target == ContentStatus.PUBLISHED) {
            requireProjectQuality(p, code != null);
        }
        p.setStatus(target);
        projects.flush();
        events.publishEvent(projectChange(p, List.of()).build());
        return toAdmin(p, code);
    }

    public AdminProject uploadProjectCode(Long id, InputStream zip) throws IOException {
        Project p = project(id);
        byte[] normalized = ProjectZips.normalizeUpload(zip, p.getSlug());
        String sha = ProjectZips.sha256(normalized);
        projectCode.findById(p.getId()).ifPresentOrElse(
                existing -> existing.replace(normalized, sha),
                () -> projectCode.save(new ProjectCode(p.getId(), normalized, sha)));
        events.publishEvent(projectChange(p, List.of()).build());
        return toAdmin(p, new CodeInfo(p.getId(), normalized.length, sha));
    }

    public void deleteProject(Long id) {
        Project p = project(id);
        if (p.getStatus() == ContentStatus.PUBLISHED) {
            throw new Conflict("Unpublish the project before deleting it.");
        }
        ContentChanged.Builder change = projectChange(p, List.of());
        projects.delete(p);
        events.publishEvent(change.build());
    }

    // =====================================================================================
    // Library entries
    // =====================================================================================

    @Transactional(readOnly = true)
    public List<AdminEntrySummary> listEntries(String kindPath) {
        List<Entry> list = kindPath == null || kindPath.isBlank()
                ? entries.findAllByOrderByKindAscTitleAsc()
                : entries.findByKindOrderByTitleAsc(entryKind(kindPath));
        return list.stream()
                .map(e -> new AdminEntrySummary(e.getId(), e.getKind().path(), e.getSlug(), e.getTitle(),
                        e.getStatus().name(), entryIssues(e), e.getUpdatedAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public AdminEntry getEntry(Long id) {
        return toAdmin(entry(id));
    }

    public AdminEntry createEntry(EntryForm form) {
        EntryKind kind = entryKind(form.kind());
        if (entries.existsByKindAndSlug(kind, form.slug())) {
            throw new Conflict("This library already has an entry with slug '" + form.slug() + "'.");
        }
        Entry e = new Entry(kind, form.slug(), form.title());
        apply(e, form);
        entries.save(e);
        events.publishEvent(entryChange(e, List.of(), null).build());
        return toAdmin(e);
    }

    public AdminEntry updateEntry(Long id, EntryForm form) {
        Entry e = entry(id);
        checkVersion(form.version(), e.getVersion());
        EntryKind kind = entryKind(form.kind());
        EntryKind oldKind = e.getKind();
        String oldSlug = e.getSlug();
        String oldSection = e.getSectionSlug();
        List<String> oldTopics = List.copyOf(e.getRelatedTopics());
        if ((kind != oldKind || !oldSlug.equals(form.slug())) && entries.existsByKindAndSlug(kind, form.slug())) {
            throw new Conflict("This library already has an entry with slug '" + form.slug() + "'.");
        }
        e.setKind(kind);
        e.setSlug(form.slug());
        apply(e, form);
        if (e.getStatus() == ContentStatus.PUBLISHED) {
            requireEntryQuality(e);
        }
        entries.flush();
        ContentChanged.Builder change = entryChange(e, oldTopics, oldSection)
                .library(oldKind.path()).entry(oldKind.path(), oldSlug);
        events.publishEvent(change.build());
        return toAdmin(e);
    }

    public AdminEntry setEntryStatus(Long id, String status) {
        Entry e = entry(id);
        ContentStatus target = parse(ContentStatus.class, status, "status");
        if (target == ContentStatus.PUBLISHED) {
            requireEntryQuality(e);
        }
        e.setStatus(target);
        entries.flush();
        events.publishEvent(entryChange(e, List.of(), null).build());
        return toAdmin(e);
    }

    public void deleteEntry(Long id) {
        Entry e = entry(id);
        if (e.getStatus() == ContentStatus.PUBLISHED) {
            throw new Conflict("Unpublish the entry before deleting it.");
        }
        ContentChanged.Builder change = entryChange(e, List.of(), null);
        entries.delete(e);
        events.publishEvent(change.build());
    }

    private Entry entry(Long id) {
        return entries.findById(id).orElseThrow(() -> ApiExceptions.notFound("Entry"));
    }

    private static EntryKind entryKind(String value) {
        return EntryKind.parse(value).orElseThrow(() -> new BadRequest(
                "kind must be one of " + java.util.Arrays.stream(EntryKind.values()).map(EntryKind::path).toList()));
    }

    private void apply(Entry e, EntryForm form) {
        e.setTitle(form.title());
        e.setSummary(nz(form.summary()));
        String section = form.sectionSlug() == null || form.sectionSlug().isBlank() ? null : form.sectionSlug().strip();
        if (section != null && sections.findBySlug(section).isEmpty()) {
            throw new BadRequest("Section '" + section + "' does not exist.");
        }
        e.setSectionSlug(section);
        e.setBodyMdx(nz(form.bodyMdx()).strip());
        e.setRelatedTopics(list(form.relatedTopics()));
        e.setTags(list(form.tags()));
        e.setDocs(list(form.docs()).stream().map(d -> new DocLink(d.title().strip(), d.url().strip())).toList());
    }

    private List<String> entryIssues(Entry e) {
        return QualityRules.checkEntry(e.getKind(), e.getSummary(), e.getBodyMdx(), e.getDocs());
    }

    private void requireEntryQuality(Entry e) {
        List<String> issues = entryIssues(e);
        if (!issues.isEmpty()) {
            throw new QualityRuleViolation("This entry is not ready to publish.", issues);
        }
    }

    /** The entry's page, its library list, its section page and the topic pages that link to it. */
    private ContentChanged.Builder entryChange(Entry e, List<String> extraTopics, String extraSection) {
        ContentChanged.Builder change = ContentChanged.builder().library(e.getKind().path())
                .entry(e.getKind().path(), e.getSlug()).sitemap();
        for (String section : new String[] { e.getSectionSlug(), extraSection }) {
            if (section != null) {
                change.section(section);
            }
        }
        for (String key : e.getRelatedTopics()) {
            String[] parts = key.split("/", 2);
            change.topic(parts[0], parts[1]);
        }
        for (String key : extraTopics) {
            String[] parts = key.split("/", 2);
            change.topic(parts[0], parts[1]);
        }
        return change;
    }

    private AdminEntry toAdmin(Entry e) {
        List<DocLinkForm> docs = e.getDocs().stream().map(d -> new DocLinkForm(d.getTitle(), d.getUrl())).toList();
        return new AdminEntry(e.getId(), e.getKind().path(), e.getKind().label(), e.getSlug(), e.getTitle(),
                e.getSummary(), e.getSectionSlug(), e.getStatus().name(), e.getBodyMdx(),
                List.copyOf(e.getRelatedTopics()), List.copyOf(e.getTags()), docs, e.getKind().requiredHeadings(),
                entryIssues(e), e.getVersion(), e.getUpdatedAt());
    }

    private static void requireFreeSectionSlug(String slug) {
        if (Slugs.RESERVED_SECTION_SLUGS.contains(slug)) {
            throw new BadRequest("'" + slug + "' is used by the site itself. Pick another slug.");
        }
    }

    // =====================================================================================
    // Helpers
    // =====================================================================================

    private void publishTopicChange(Topic t) {
        String s = t.getSection().getSlug();
        events.publishEvent(ContentChanged.builder().section(s).topic(s, t.getSlug()).build());
    }

    private ContentChanged.Builder projectChange(Project p, List<String> extraTopics) {
        ContentChanged.Builder change = ContentChanged.builder().projects().templates().project(p.getSlug()).sitemap();
        for (String key : p.getRelatedTopics()) {
            String[] parts = key.split("/", 2);
            change.topic(parts[0], parts[1]);
        }
        for (String key : extraTopics) {
            String[] parts = key.split("/", 2);
            change.topic(parts[0], parts[1]);
        }
        return change;
    }

    /** Topics just before and after this one: their prev/next links show this topic's title. */
    private List<Topic> neighbours(Topic t) {
        List<Topic> siblings = topics.findBySectionIdOrderByPositionAsc(t.getSection().getId());
        List<Topic> out = new ArrayList<>(2);
        for (int i = 0; i < siblings.size(); i++) {
            if (siblings.get(i).getId().equals(t.getId())) {
                if (i > 0) {
                    out.add(siblings.get(i - 1));
                }
                if (i < siblings.size() - 1) {
                    out.add(siblings.get(i + 1));
                }
            }
        }
        return out;
    }

    /** Keeps prerequisite and related-topic references valid when a slug changes. */
    private void renameTopicKeys(String oldPrefix, String newPrefix) {
        boolean isPrefix = oldPrefix.endsWith("/");
        String match = isPrefix ? oldPrefix + "%" : oldPrefix;
        String sql = """
                update %s set %s = array(
                  select case when k like :match then :newPrefix || substr(k, length(:oldPrefix) + 1) else k end
                  from unnest(%s) as k)
                where exists (select 1 from unnest(%s) as k where k like :match)""";
        for (String[] target : new String[][] { { "topic", "prerequisites" }, { "project", "related_topics" },
                { "entry", "related_topics" } }) {
            jdbc.sql(sql.formatted(target[0], target[1], target[1], target[1]))
                    .param("match", match)
                    .param("oldPrefix", oldPrefix)
                    .param("newPrefix", newPrefix)
                    .update();
        }
    }

    private void requireQuality(Topic t, LevelCounts c) {
        if (t.getStatus() != ContentStatus.PUBLISHED) {
            return;
        }
        List<String> issues = issues(t, c, true);
        if (!issues.isEmpty()) {
            throw new QualityRuleViolation(
                    "This topic is published, so it must keep passing the quality rules. Unpublish it first to make this change.",
                    issues);
        }
    }

    private void requireProjectQuality(Project p, boolean hasCode) {
        List<String> issues = QualityRules.checkProject(p.getSummary(), p.getReadmeMdx(), hasCode, p.getTags());
        if (!issues.isEmpty()) {
            throw new QualityRuleViolation("This project is not ready to publish.", issues);
        }
    }

    private List<String> issues(Topic t, LevelCounts c) {
        return issues(t, c, false);
    }

    private List<String> issues(Topic t, LevelCounts c, boolean includeDocsCheck) {
        List<String> issues = QualityRules.checkTopic(t.getLessonMdx(), t.getCheatsheetMdx(), t.getDocs(), c);
        if (includeDocsCheck) {
            for (DocLink d : t.getDocs()) {
                if (!QualityRules.isDocsUrl(d.getUrl())) {
                    issues.add("Doc link '" + d.getTitle() + "' is not an https link.");
                }
            }
        }
        return issues;
    }

    private LevelCounts counts(Topic t) {
        return LevelCounts.byTopic(questions.countByTopic(t.getId())).getOrDefault(t.getId(), LevelCounts.NONE);
    }

    private CodeInfo codeInfo(Project p) {
        return projectCode.findInfo(List.of(p.getId())).stream().findFirst().orElse(null);
    }

    private Topic topic(Long id) {
        return topics.findWithSection(id).orElseThrow(() -> ApiExceptions.notFound("Topic"));
    }

    private Project project(Long id) {
        return projects.findById(id).orElseThrow(() -> ApiExceptions.notFound("Project"));
    }

    private static void apply(Topic t, TopicForm form) {
        t.setSummary(nz(form.summary()));
        t.setReadMinutes(form.readMinutes());
        t.setLessonMdx(nz(form.lessonMdx()).strip());
        t.setCheatsheetMdx(nz(form.cheatsheetMdx()).strip());
        t.setPrerequisites(list(form.prerequisites()));
        t.setTags(list(form.tags()));
        t.setDocs(list(form.docs()).stream().map(d -> new DocLink(d.title().strip(), d.url().strip())).toList());
    }

    private static void apply(Question q, QuestionForm form) {
        q.setKey(form.key());
        q.setLevel(parse(Level.class, form.level(), "level"));
        q.setType(parse(QuestionType.class, form.type(), "type"));
        q.setQuestion(form.question().strip());
        q.setShortAnswer(form.shortAnswer().strip());
        q.setAnswer(form.answer().strip());
        String code = nz(form.code()).stripTrailing();
        if (!code.isBlank() && nz(form.codeLang()).isBlank()) {
            throw new BadRequest("Pick the code language (codeLang) when the question has code.");
        }
        q.setCode(code);
        q.setCodeLang(nz(form.codeLang()));
        q.setFollowUps(list(form.followUps()));
        q.setMistakes(list(form.mistakes()));
        q.setDocsUrl(form.docsUrl().strip());
        q.setTags(list(form.tags()));
    }

    private static void apply(Project p, ProjectForm form) {
        p.setTitle(form.title());
        p.setSummary(nz(form.summary()));
        p.setLevel(parse(Level.class, form.level(), "level"));
        p.setKind(form.kind() == null || form.kind().isBlank() ? ProjectKind.PROJECT
                : parse(ProjectKind.class, form.kind(), "kind"));
        p.setSectionSlug(form.sectionSlug() == null || form.sectionSlug().isBlank() ? null : form.sectionSlug());
        p.setRelatedTopics(list(form.relatedTopics()));
        p.setTags(list(form.tags()));
        p.setStack(list(form.stack()));
        p.setScaleTarget(nz(form.scaleTarget()));
        p.setReadmeMdx(nz(form.readmeMdx()).strip());
    }

    private static void checkVersion(Long formVersion, long currentVersion) {
        if (formVersion == null) {
            throw new BadRequest("version is required when updating.");
        }
        if (formVersion != currentVersion) {
            throw new Conflict("This item was changed after you opened it. Reload and apply your edit again.");
        }
    }

    private static <E extends Enum<E>> E parse(Class<E> type, String value, String field) {
        try {
            return Enum.valueOf(type, Objects.requireNonNull(value).strip().toUpperCase(Locale.ROOT));
        } catch (RuntimeException e) {
            throw new BadRequest(field + " must be one of " + List.of(type.getEnumConstants()));
        }
    }

    private AdminSection toAdmin(Section s, long topicCount) {
        return new AdminSection(s.getId(), s.getSlug(), s.getTitle(), s.getTagline(), s.getIcon(), s.getPosition(),
                topicCount, s.getVersion());
    }

    private AdminTopic toAdmin(Topic t, LevelCounts c) {
        List<DocLinkForm> docs = t.getDocs().stream().map(d -> new DocLinkForm(d.getTitle(), d.getUrl())).toList();
        return new AdminTopic(t.getId(), t.getSection().getId(), t.getSection().getSlug(), t.getSection().getTitle(),
                t.getSlug(), t.getTitle(), t.getSummary(), t.getPosition(), t.getReadMinutes(), t.getStatus().name(),
                t.getLessonMdx(), t.getCheatsheetMdx(), List.copyOf(t.getPrerequisites()), List.copyOf(t.getTags()),
                docs, c, issues(t, c), t.getVersion(), t.getUpdatedAt());
    }

    private static AdminQuestion toAdmin(Question q) {
        return new AdminQuestion(q.getId(), q.getKey(), q.getPosition(), q.getLevel().name(), q.getType().name(),
                q.getQuestion(), q.getShortAnswer(), q.getAnswer(), q.getCode(), q.getCodeLang(),
                List.copyOf(q.getFollowUps()), List.copyOf(q.getMistakes()), q.getDocsUrl(), List.copyOf(q.getTags()),
                q.getVersion());
    }

    private static AdminProject toAdmin(Project p, CodeInfo code) {
        List<String> issues = QualityRules.checkProject(p.getSummary(), p.getReadmeMdx(), code != null, p.getTags());
        return new AdminProject(p.getId(), p.getSlug(), p.getTitle(), p.getSummary(), p.getLevel().name(),
                p.getStatus().name(), p.getSectionSlug(), List.copyOf(p.getRelatedTopics()), List.copyOf(p.getTags()),
                List.copyOf(p.getStack()), p.getScaleTarget(), p.getReadmeMdx(), code == null ? 0 : code.sizeBytes(),
                code == null ? null : code.sha256(), issues, p.getVersion(), p.getUpdatedAt(), p.getKind().name());
    }

    private static String icon(String icon) {
        return icon == null || icon.isBlank() ? "book" : icon.strip();
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }

    private static <T> List<T> list(List<T> value) {
        return value == null ? List.of() : value;
    }
}
