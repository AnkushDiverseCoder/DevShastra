package dev.devshastra.admin;

import java.time.Instant;
import java.util.List;

import dev.devshastra.catalog.LevelCounts;
import dev.devshastra.common.Slugs;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Request and response shapes of the admin API. */
public final class AdminDtos {

    private AdminDtos() {
    }

    // ---- Sections ----

    public record SectionForm(
            @NotBlank @Pattern(regexp = Slugs.REGEX, message = "lowercase words joined by hyphens") @Size(max = 80) String slug,
            @NotBlank @Size(max = 120) String title,
            @Size(max = 300) String tagline,
            @Size(max = 40) String icon,
            @Min(1) @Max(999) int position,
            Long version) {
    }

    public record AdminSection(Long id, String slug, String title, String tagline, String icon, int position,
            long topicCount, long version) {
    }

    // ---- Topics ----

    public record DocLinkForm(@NotBlank @Size(max = 200) String title,
            @NotBlank @Size(max = 1000) @Pattern(regexp = "^https://.+", message = "must be an https link") String url) {
    }

    public record TopicForm(
            @NotBlank @Pattern(regexp = Slugs.REGEX, message = "lowercase words joined by hyphens") @Size(max = 120) String slug,
            @NotBlank @Size(max = 200) String title,
            @Size(max = 600) String summary,
            @Min(1) @Max(999) int position,
            @Min(1) @Max(120) int readMinutes,
            String lessonMdx,
            String cheatsheetMdx,
            List<@Pattern(regexp = Slugs.TOPIC_KEY_REGEX, message = "use section-slug/topic-slug") String> prerequisites,
            List<@NotBlank @Size(max = 40) String> tags,
            List<@Valid DocLinkForm> docs,
            Long version) {
    }

    public record AdminTopicSummary(Long id, String slug, String title, int position, String status,
            LevelCounts questionCounts, List<String> issues, Instant updatedAt) {
    }

    public record AdminTopic(Long id, Long sectionId, String sectionSlug, String sectionTitle, String slug,
            String title, String summary, int position, int readMinutes, String status, String lessonMdx,
            String cheatsheetMdx, List<String> prerequisites, List<String> tags, List<DocLinkForm> docs,
            LevelCounts questionCounts, List<String> issues, long version, Instant updatedAt) {
    }

    public record StatusForm(@NotNull String status) {
    }

    // ---- Questions ----

    public record QuestionForm(
            @NotBlank @Pattern(regexp = Slugs.REGEX, message = "lowercase words joined by hyphens") @Size(max = 120) String key,
            @Min(1) @Max(999) Integer position,
            @NotBlank String level,
            @NotBlank String type,
            @NotBlank String question,
            @NotBlank String shortAnswer,
            @NotBlank String answer,
            String code,
            @Size(max = 20) String codeLang,
            List<@NotBlank String> followUps,
            List<@NotBlank String> mistakes,
            @NotBlank @Size(max = 1000) @Pattern(regexp = "^https://.+", message = "must be an https link") String docsUrl,
            List<@NotBlank @Size(max = 40) String> tags,
            Long version) {
    }

    public record AdminQuestion(Long id, String key, int position, String level, String type, String question,
            String shortAnswer, String answer, String code, String codeLang, List<String> followUps,
            List<String> mistakes, String docsUrl, List<String> tags, long version) {
    }

    // ---- Projects ----

    public record ProjectForm(
            @NotBlank @Pattern(regexp = Slugs.REGEX, message = "lowercase words joined by hyphens") @Size(max = 120) String slug,
            @NotBlank @Size(max = 200) String title,
            @Size(max = 600) String summary,
            @NotBlank String level,
            @Size(max = 80) String sectionSlug,
            List<@Pattern(regexp = Slugs.TOPIC_KEY_REGEX, message = "use section-slug/topic-slug") String> relatedTopics,
            List<@NotBlank @Size(max = 40) String> tags,
            List<@NotBlank @Size(max = 60) String> stack,
            @Size(max = 300) String scaleTarget,
            String readmeMdx,
            String kind,
            Long version) {
    }

    public record AdminProject(Long id, String slug, String title, String summary, String level, String status,
            String sectionSlug, List<String> relatedTopics, List<String> tags, List<String> stack,
            String scaleTarget, String readmeMdx, long codeSizeBytes, String codeSha256, List<String> issues,
            long version, Instant updatedAt, String kind) {
    }

    // ---- Library entries ----

    public record EntryForm(
            @NotBlank String kind,
            @NotBlank @Pattern(regexp = Slugs.REGEX, message = "lowercase words joined by hyphens") @Size(max = 120) String slug,
            @NotBlank @Size(max = 200) String title,
            @Size(max = 600) String summary,
            @Size(max = 80) String sectionSlug,
            String bodyMdx,
            List<@Pattern(regexp = Slugs.TOPIC_KEY_REGEX, message = "use section-slug/topic-slug") String> relatedTopics,
            List<@NotBlank @Size(max = 40) String> tags,
            List<@Valid DocLinkForm> docs,
            Long version) {
    }

    /** kind is the URL segment (compare, errors, internals, breakdowns). */
    public record AdminEntry(Long id, String kind, String kindLabel, String slug, String title, String summary,
            String sectionSlug, String status, String bodyMdx, List<String> relatedTopics, List<String> tags,
            List<DocLinkForm> docs, List<String> requiredHeadings, List<String> issues, long version,
            Instant updatedAt) {
    }

    public record AdminEntrySummary(Long id, String kind, String slug, String title, String status,
            List<String> issues, Instant updatedAt) {
    }

    // ---- Dashboard ----

    public record Overview(long sections, long topics, long publishedTopics, long draftTopics, long questions,
            long projects, long publishedProjects, List<AdminTopicIssue> topicsNeedingWork, long entries,
            long publishedEntries) {
    }

    public record AdminTopicIssue(Long id, String sectionSlug, String slug, String title, String status,
            LevelCounts questionCounts, List<String> issues) {
    }
}
