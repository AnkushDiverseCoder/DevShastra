package dev.devshastra.content;

import java.util.List;

import dev.devshastra.catalog.ContentStatus;
import dev.devshastra.catalog.EntryKind;
import dev.devshastra.catalog.ProjectKind;
import dev.devshastra.catalog.Level;
import dev.devshastra.catalog.QuestionType;
import dev.devshastra.learn.TrackBundle.TrackData;

/**
 * Content parsed and validated from the content folder, ready to store. {@code incomplete} lists what live
 * library pages still miss ({@link dev.devshastra.catalog.QualityRules}); it does not stop an import.
 */
public record ContentBundle(List<SectionData> sections, List<ProjectData> projects, List<EntryData> entries,
        List<TrackData> tracks, List<String> incomplete) {

    public record SectionData(String slug, String title, String tagline, String icon, List<TopicData> topics) {
    }

    public record DocData(String title, String url) {
    }

    public record TopicData(String slug, int position, String title, String summary, int readMinutes,
            ContentStatus status, String lessonMdx, String cheatsheetMdx, List<String> prerequisites,
            List<DocData> docs, List<String> tags, List<QuestionData> questions) {
    }

    public record QuestionData(String key, Level level, QuestionType type, String question, String shortAnswer,
            String answer, String code, String codeLang, List<String> followUps, List<String> mistakes,
            String docsUrl, List<String> tags) {
    }

    public record EntryData(EntryKind kind, String slug, String title, String summary, String sectionSlug,
            ContentStatus status, String bodyMdx, List<String> relatedTopics, List<String> tags,
            List<DocData> docs) {
    }

    public record ProjectData(String slug, String title, String summary, ProjectKind kind, Level level,
            ContentStatus status,
            String sectionSlug, List<String> relatedTopics, List<String> tags, List<String> stack,
            String scaleTarget, String readmeMdx, byte[] codeZip) {
    }

    public int topicCount() {
        return sections.stream().mapToInt(s -> s.topics().size()).sum();
    }

    public int practiceItemCount() {
        return tracks.stream().flatMap(t -> t.levels().stream()).flatMap(l -> l.sets().stream())
                .mapToInt(s -> s.items().size()).sum();
    }

    public int problemCount() {
        return tracks.stream().flatMap(t -> t.levels().stream()).mapToInt(l -> l.problems().size()).sum();
    }

    public int questionCount() {
        return sections.stream().flatMap(s -> s.topics().stream()).mapToInt(t -> t.questions().size()).sum();
    }
}
