package dev.devshastra.content;

import java.io.IOException;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.devshastra.catalog.Entry;
import dev.devshastra.catalog.EntryRepository;
import dev.devshastra.catalog.ProjectKind;
import dev.devshastra.content.ContentFiles.EntryFile;
import dev.devshastra.catalog.Project;
import dev.devshastra.catalog.ProjectCodeRepository;
import dev.devshastra.catalog.ProjectRepository;
import dev.devshastra.catalog.Question;
import dev.devshastra.catalog.QuestionRepository;
import dev.devshastra.catalog.Section;
import dev.devshastra.catalog.SectionRepository;
import dev.devshastra.catalog.Topic;
import dev.devshastra.catalog.TopicRepository;
import dev.devshastra.content.ContentFiles.DocFile;
import dev.devshastra.content.ContentFiles.ProjectFile;
import dev.devshastra.content.ContentFiles.QuestionFile;
import dev.devshastra.content.ContentFiles.SectionFile;
import dev.devshastra.content.ContentFiles.TopicMetaFile;
import tools.jackson.dataformat.yaml.YAMLMapper;
import tools.jackson.dataformat.yaml.YAMLWriteFeature;

/**
 * Writes all content from the database as a ZIP in the content-folder format. Unzip it over the
 * repository's content/ folder and commit, and the open-source repo matches the live site.
 */
@Service
public class ContentExporter {

    private final YAMLMapper yaml = YAMLMapper.builder()
            .enable(YAMLWriteFeature.LITERAL_BLOCK_STYLE)
            .enable(YAMLWriteFeature.MINIMIZE_QUOTES)
            .disable(YAMLWriteFeature.WRITE_DOC_START_MARKER)
            .build();

    private final SectionRepository sections;
    private final TopicRepository topics;
    private final QuestionRepository questions;
    private final ProjectRepository projects;
    private final ProjectCodeRepository projectCode;
    private final EntryRepository entries;

    public ContentExporter(SectionRepository sections, TopicRepository topics, QuestionRepository questions,
            ProjectRepository projects, ProjectCodeRepository projectCode, EntryRepository entries) {
        this.sections = sections;
        this.topics = topics;
        this.questions = questions;
        this.projects = projects;
        this.projectCode = projectCode;
        this.entries = entries;
    }

    @Transactional(readOnly = true)
    public void writeZip(OutputStream out) {
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            List<Section> allSections = sections.findAllByOrderByPositionAsc();
            put(zip, "content/sections.yaml", yaml.writeValueAsString(allSections.stream()
                    .map(s -> new SectionFile(s.getSlug(), s.getTitle(), s.getTagline(), s.getIcon()))
                    .toList()));

            Map<Long, List<Topic>> bySection = topics.findAllOrdered().stream()
                    .collect(Collectors.groupingBy(t -> t.getSection().getId()));
            for (Section s : allSections) {
                for (Topic t : bySection.getOrDefault(s.getId(), List.of())) {
                    String dir = "content/%s/%02d-%s/".formatted(s.getSlug(), t.getPosition(), t.getSlug());
                    TopicMetaFile meta = new TopicMetaFile(t.getTitle(), t.getSummary(), t.getReadMinutes(),
                            t.getStatus().name().toLowerCase(Locale.ROOT), List.copyOf(t.getPrerequisites()),
                            t.getDocs().stream().map(d -> new DocFile(d.getTitle(), d.getUrl())).toList(),
                            List.copyOf(t.getTags()));
                    put(zip, dir + "meta.yaml", yaml.writeValueAsString(meta));
                    put(zip, dir + "lesson.mdx", t.getLessonMdx() + "\n");
                    if (!t.getCheatsheetMdx().isBlank()) {
                        put(zip, dir + "cheatsheet.mdx", t.getCheatsheetMdx() + "\n");
                    }
                    List<QuestionFile> qs = questions.findByTopicIdOrderByPositionAsc(t.getId()).stream()
                            .map(ContentExporter::toFile).toList();
                    put(zip, dir + "questions.yaml", yaml.writeValueAsString(qs));
                }
            }

            for (Project p : projects.findAllByOrderByTitleAsc()) {
                String dir = "content/projects/" + p.getSlug() + "/";
                ProjectFile file = new ProjectFile(p.getTitle(), p.getSummary(),
                        p.getKind() == ProjectKind.PROJECT ? null : p.getKind().name().toLowerCase(Locale.ROOT),
                        p.getLevel().name().toLowerCase(Locale.ROOT), p.getStatus().name().toLowerCase(Locale.ROOT),
                        p.getSectionSlug(), List.copyOf(p.getRelatedTopics()), List.copyOf(p.getTags()),
                        List.copyOf(p.getStack()), p.getScaleTarget());
                put(zip, dir + "project.yaml", yaml.writeValueAsString(file));
                put(zip, dir + "README.mdx", p.getReadmeMdx() + "\n");
                projectCode.findById(p.getId()).ifPresent(code -> {
                    for (var entry : ProjectZips.entriesWithoutRoot(code.getZip()).entrySet()) {
                        put(zip, dir + "code/" + entry.getKey(), entry.getValue());
                    }
                });
            }
            for (Entry e : entries.findAllByOrderByKindAscTitleAsc()) {
                String dir = "content/library/" + e.path() + "/";
                EntryFile file = new EntryFile(e.getTitle(), e.getSummary(),
                        e.getStatus().name().toLowerCase(Locale.ROOT), e.getSectionSlug(),
                        List.copyOf(e.getRelatedTopics()), List.copyOf(e.getTags()),
                        e.getDocs().stream().map(d -> new DocFile(d.getTitle(), d.getUrl())).toList());
                put(zip, dir + "entry.yaml", yaml.writeValueAsString(file));
                put(zip, dir + "body.mdx", e.getBodyMdx() + "\n");
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static QuestionFile toFile(Question q) {
        return new QuestionFile(q.getKey(), q.getLevel().name().toLowerCase(Locale.ROOT),
                q.getType().name().toLowerCase(Locale.ROOT), q.getQuestion(), q.getShortAnswer(), q.getAnswer(),
                q.getCode(), q.getCodeLang(), List.copyOf(q.getFollowUps()), List.copyOf(q.getMistakes()),
                q.getDocsUrl(), List.copyOf(q.getTags()));
    }

    private static void put(ZipOutputStream zip, String name, String text) {
        put(zip, name, text.getBytes(StandardCharsets.UTF_8));
    }

    private static void put(ZipOutputStream zip, String name, byte[] bytes) {
        try {
            zip.putNextEntry(new ZipEntry(name));
            zip.write(bytes);
            zip.closeEntry();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
