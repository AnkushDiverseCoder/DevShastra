package dev.devshastra.publicapi;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.devshastra.catalog.ContentStatus;
import dev.devshastra.catalog.LevelCounts;
import dev.devshastra.catalog.Project;
import dev.devshastra.catalog.ProjectCodeRepository;
import dev.devshastra.catalog.ProjectRepository;
import dev.devshastra.catalog.Question;
import dev.devshastra.catalog.QuestionRepository;
import dev.devshastra.catalog.Repositories.CodeInfo;
import dev.devshastra.catalog.Repositories.IdCount;
import dev.devshastra.catalog.Repositories.TopicRef;
import dev.devshastra.catalog.Section;
import dev.devshastra.catalog.SectionRepository;
import dev.devshastra.catalog.Topic;
import dev.devshastra.catalog.TopicRepository;
import dev.devshastra.common.ApiExceptions;
import dev.devshastra.config.DevShastraProperties;
import dev.devshastra.publicapi.PublicDtos.Cheatsheet;
import dev.devshastra.publicapi.PublicDtos.DocLinkDto;
import dev.devshastra.publicapi.PublicDtos.ProjectDetail;
import dev.devshastra.publicapi.PublicDtos.ProjectSummary;
import dev.devshastra.publicapi.PublicDtos.QuestionDto;
import dev.devshastra.publicapi.PublicDtos.SectionDetail;
import dev.devshastra.publicapi.PublicDtos.SectionSummary;
import dev.devshastra.publicapi.PublicDtos.Sitemap;
import dev.devshastra.publicapi.PublicDtos.TopicDetail;
import dev.devshastra.publicapi.PublicDtos.TopicRefDto;
import dev.devshastra.publicapi.PublicDtos.TopicSummary;

/**
 * Read-only queries for the public site. Every method runs a fixed, small number of indexed
 * queries (no N+1), so a page render costs a few milliseconds of database time.
 */
@Service
@Transactional(readOnly = true)
public class CatalogService {

    private final SectionRepository sections;
    private final TopicRepository topics;
    private final QuestionRepository questions;
    private final ProjectRepository projects;
    private final ProjectCodeRepository projectCode;
    private final Set<ContentStatus> visible;

    public CatalogService(SectionRepository sections, TopicRepository topics, QuestionRepository questions,
            ProjectRepository projects, ProjectCodeRepository projectCode, DevShastraProperties props) {
        this.sections = sections;
        this.topics = topics;
        this.questions = questions;
        this.projects = projects;
        this.projectCode = projectCode;
        this.visible = props.publicSite().showDrafts()
                ? Set.of(ContentStatus.DRAFT, ContentStatus.PUBLISHED)
                : Set.of(ContentStatus.PUBLISHED);
    }

    public List<SectionSummary> listSections() {
        Map<Long, Long> counts = topics.countPerSection(visible).stream()
                .collect(Collectors.toMap(IdCount::id, IdCount::count));
        return sections.findAllByOrderByPositionAsc().stream()
                .map(s -> new SectionSummary(s.getSlug(), s.getTitle(), s.getTagline(), s.getIcon(),
                        s.getPosition(), counts.getOrDefault(s.getId(), 0L)))
                .toList();
    }

    public SectionDetail getSection(String slug) {
        Section section = sections.findBySlug(slug).orElseThrow(() -> ApiExceptions.notFound("Section"));
        Map<Long, LevelCounts> counts = LevelCounts.byTopic(questions.countBySection(section.getId()));
        List<TopicSummary> list = topics.findBySectionIdAndStatusInOrderByPositionAsc(section.getId(), visible)
                .stream()
                .map(t -> new TopicSummary(t.getSlug(), t.getTitle(), t.getSummary(), t.getPosition(),
                        t.getReadMinutes(), t.getStatus().name(), counts.getOrDefault(t.getId(), LevelCounts.NONE)))
                .toList();
        return new SectionDetail(section.getSlug(), section.getTitle(), section.getTagline(), section.getIcon(),
                section.getPosition(), list);
    }

    public TopicDetail getTopic(String sectionSlug, String topicSlug) {
        Topic topic = visibleTopic(sectionSlug, topicSlug);
        Section section = topic.getSection();

        List<Topic> siblings = topics.findBySectionIdAndStatusInOrderByPositionAsc(section.getId(), visible);
        int index = indexOf(siblings, topic.getId());
        TopicRefDto prev = index > 0 ? ref(siblings.get(index - 1)) : null;
        TopicRefDto next = index >= 0 && index < siblings.size() - 1 ? ref(siblings.get(index + 1)) : null;

        Map<String, TopicRef> refs = visibleRefs();
        List<TopicRefDto> prerequisites = topic.getPrerequisites().stream()
                .map(refs::get).filter(r -> r != null)
                .map(r -> new TopicRefDto(r.sectionSlug(), r.slug(), r.title()))
                .toList();

        LevelCounts counts = LevelCounts.byTopic(questions.countByTopic(topic.getId()))
                .getOrDefault(topic.getId(), LevelCounts.NONE);

        List<Project> related = projects.findRelatedToTopic(topic.key(), names(visible));
        List<ProjectSummary> relatedProjects = summaries(related);

        return new TopicDetail(section.getSlug(), section.getTitle(), topic.getSlug(), topic.getTitle(),
                topic.getSummary(), topic.getReadMinutes(), topic.getStatus().name(), topic.getLessonMdx(),
                !topic.getCheatsheetMdx().isBlank(), docs(topic), prerequisites, List.copyOf(topic.getTags()),
                prev, next, counts, relatedProjects, topic.getUpdatedAt());
    }

    public Cheatsheet getCheatsheet(String sectionSlug, String topicSlug) {
        Topic topic = visibleTopic(sectionSlug, topicSlug);
        if (topic.getCheatsheetMdx().isBlank()) {
            throw ApiExceptions.notFound("Cheat sheet");
        }
        return new Cheatsheet(topic.getSection().getSlug(), topic.getSection().getTitle(), topic.getSlug(),
                topic.getTitle(), topic.getCheatsheetMdx(), docs(topic));
    }

    public List<QuestionDto> getQuestions(String sectionSlug, String topicSlug) {
        Topic topic = visibleTopic(sectionSlug, topicSlug);
        return questions.findByTopicIdOrderByPositionAsc(topic.getId()).stream()
                .map(CatalogService::toDto)
                .toList();
    }

    public List<ProjectSummary> listProjects() {
        return summaries(projects.findByStatusInOrderByTitleAsc(visible));
    }

    public ProjectDetail getProject(String slug) {
        Project p = projects.findBySlug(slug)
                .filter(x -> visible.contains(x.getStatus()))
                .orElseThrow(() -> ApiExceptions.notFound("Project"));
        Map<String, TopicRef> refs = visibleRefs();
        List<TopicRefDto> related = p.getRelatedTopics().stream()
                .map(refs::get).filter(r -> r != null)
                .map(r -> new TopicRefDto(r.sectionSlug(), r.slug(), r.title()))
                .toList();
        long size = projectCode.findInfo(List.of(p.getId())).stream()
                .mapToLong(CodeInfo::sizeBytes).findFirst().orElse(0);
        return new ProjectDetail(p.getSlug(), p.getTitle(), p.getSummary(), p.getLevel().name(),
                p.getStatus().name(), p.getSectionSlug(), List.copyOf(p.getTags()), List.copyOf(p.getStack()),
                p.getScaleTarget(), p.getReadmeMdx(), related, size, p.getUpdatedAt());
    }

    public Sitemap sitemap() {
        List<String> sectionSlugs = sections.findAllByOrderByPositionAsc().stream().map(Section::getSlug).toList();
        List<TopicRefDto> topicRefs = topics.findRefs(visible).stream()
                .map(r -> new TopicRefDto(r.sectionSlug(), r.slug(), r.title()))
                .toList();
        List<String> projectSlugs = projects.findByStatusInOrderByTitleAsc(visible).stream()
                .map(Project::getSlug).toList();
        return new Sitemap(sectionSlugs, topicRefs, projectSlugs);
    }

    Topic visibleTopic(String sectionSlug, String topicSlug) {
        return topics.findBySlugs(sectionSlug, topicSlug)
                .filter(t -> visible.contains(t.getStatus()))
                .orElseThrow(() -> ApiExceptions.notFound("Topic"));
    }

    Set<ContentStatus> visibleStatuses() {
        return visible;
    }

    static QuestionDto toDto(Question q) {
        return new QuestionDto(q.getKey(), q.getPosition(), q.getLevel().name(), q.getType().name(),
                q.getQuestion(), q.getShortAnswer(), q.getAnswer(), q.getCode(), q.getCodeLang(),
                List.copyOf(q.getFollowUps()), List.copyOf(q.getMistakes()), q.getDocsUrl(),
                List.copyOf(q.getTags()));
    }

    private List<ProjectSummary> summaries(List<Project> list) {
        if (list.isEmpty()) {
            return List.of();
        }
        Set<Long> withCode = new HashSet<>();
        projectCode.findInfo(list.stream().map(Project::getId).toList())
                .forEach(info -> withCode.add(info.projectId()));
        List<ProjectSummary> out = new ArrayList<>(list.size());
        for (Project p : list) {
            out.add(new ProjectSummary(p.getSlug(), p.getTitle(), p.getSummary(), p.getLevel().name(),
                    p.getStatus().name(), p.getSectionSlug(), List.copyOf(p.getTags()), List.copyOf(p.getStack()),
                    withCode.contains(p.getId())));
        }
        return out;
    }

    private Map<String, TopicRef> visibleRefs() {
        Map<String, TopicRef> map = new HashMap<>();
        topics.findRefs(visible).forEach(r -> map.put(r.key(), r));
        return map;
    }

    private static List<DocLinkDto> docs(Topic topic) {
        return topic.getDocs().stream().map(d -> new DocLinkDto(d.getTitle(), d.getUrl())).toList();
    }

    private static TopicRefDto ref(Topic t) {
        return new TopicRefDto(t.getSection().getSlug(), t.getSlug(), t.getTitle());
    }

    private static int indexOf(List<Topic> list, Long id) {
        for (int i = 0; i < list.size(); i++) {
            if (list.get(i).getId().equals(id)) {
                return i;
            }
        }
        return -1;
    }

    private static List<String> names(Set<ContentStatus> statuses) {
        return statuses.stream().map(Enum::name).toList();
    }
}
