package dev.devshastra.publicapi;

import java.time.Instant;
import java.util.List;

import dev.devshastra.catalog.LevelCounts;

/** Response shapes of the public, read-only API. */
public final class PublicDtos {

    private PublicDtos() {
    }

    public record SectionSummary(String slug, String title, String tagline, String icon, int position,
            long topicCount) {
    }

    public record SectionDetail(String slug, String title, String tagline, String icon, int position,
            List<TopicSummary> topics, List<EntrySummary> library) {
    }

    public record TopicSummary(String slug, String title, String summary, int position, int readMinutes,
            String status, LevelCounts questionCounts) {
    }

    public record TopicRefDto(String sectionSlug, String slug, String title) {
    }

    public record DocLinkDto(String title, String url) {
    }

    public record TopicDetail(String sectionSlug, String sectionTitle, String slug, String title, String summary,
            int readMinutes, String status, String lessonMdx, boolean hasCheatsheet, List<DocLinkDto> docs,
            List<TopicRefDto> prerequisites, List<String> tags, TopicRefDto prev, TopicRefDto next,
            LevelCounts questionCounts, List<ProjectSummary> projects, Instant updatedAt,
            List<EntrySummary> library) {
    }

    public record Cheatsheet(String sectionSlug, String sectionTitle, String slug, String title,
            String cheatsheetMdx, List<DocLinkDto> docs) {
    }

    public record QuestionDto(String key, int position, String level, String type, String question,
            String shortAnswer, String answer, String code, String codeLang, List<String> followUps,
            List<String> mistakes, String docsUrl, List<String> tags) {
    }

    public record ProjectSummary(String slug, String title, String summary, String level, String status,
            String sectionSlug, List<String> tags, List<String> stack, boolean hasCode, String kind) {
    }

    public record ProjectDetail(String slug, String title, String summary, String level, String status,
            String sectionSlug, List<String> tags, List<String> stack, String scaleTarget, String readmeMdx,
            List<TopicRefDto> relatedTopics, long codeSizeBytes, Instant updatedAt, String kind) {
    }

    /** Every public URL key, used by the web app for prerendering, sitemap.xml and cache warming. */
    public record Sitemap(List<String> sections, List<TopicRefDto> topics, List<String> projects,
            List<String> entries) {
    }

    // ---- Library ----

    /** kind is the URL segment: compare, errors, internals or breakdowns. */
    public record EntrySummary(String kind, String slug, String title, String summary, String sectionSlug,
            String status, List<String> tags) {
    }

    public record EntryDetail(String kind, String kindLabel, String slug, String title, String summary,
            String sectionSlug, String status, String bodyMdx, List<DocLinkDto> docs, List<TopicRefDto> relatedTopics,
            List<String> tags, Instant updatedAt) {
    }

    public record LibraryKind(String kind, String label, long count) {
    }

    public record LibraryList(String kind, String label, List<EntrySummary> entries) {
    }

    /** A topic with its number of output-prediction questions. The puzzles themselves are on one page per topic. */
    public record TrickyTopic(String sectionSlug, String sectionTitle, String topicSlug, String topicTitle,
            long puzzles) {
    }

    // ---- Prerequisite map ----

    public record MapNode(String key, String sectionSlug, String sectionTitle, String slug, String title) {
    }

    /** from is read before to. */
    public record MapEdge(String from, String to) {
    }

    public record PrerequisiteMap(List<MapNode> nodes, List<MapEdge> edges) {
    }

    public record SearchHit(String kind, String title, String snippet, String sectionSlug, String topicSlug,
            String key) {
    }
}
