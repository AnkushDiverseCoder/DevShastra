package dev.devshastra.learn;

import java.util.List;

/** JSON shapes of the public portal API. */
public final class TrackDtos {

    private TrackDtos() {
    }

    public record LevelSummary(String level, String label, String title, String summary, int lessons, int items,
            int problems, boolean checkpoint) {
    }

    /** What the level page shows about its checkpoint. The questions come from the checkpoint endpoint. */
    public record CheckpointSummary(String title, String summary, int minutes, int questions) {
    }

    public record TrackSummary(String slug, String title, String tagline, String icon, int lessons, int items,
            int problems, List<LevelSummary> levels) {
    }

    public record ProblemSummary(String slug, String key, int position, String title, String summary,
            String difficulty, List<String> tags) {
    }

    /** A test input as the browser receives it at submit time. The expected output never leaves the server. */
    public record TestInput(int no, String input, boolean example) {
    }

    public record LessonSummary(String slug, String key, int position, String title, String summary, int minutes,
            String review) {
    }

    public record SetSummary(String slug, String key, int position, String title, String summary, int items,
            List<String> types, List<String> itemKeys) {
    }

    public record LevelDetail(String level, String label, String title, String summary, List<String> outcomes,
            boolean hasMistakes, List<LessonSummary> lessons, List<SetSummary> sets, List<ProblemSummary> problems,
            CheckpointSummary checkpoint) {
    }

    public record TrackDetail(String slug, String title, String tagline, String icon, int passMark, String roadmapMdx,
            List<String> librarySections, List<LevelDetail> levels) {
    }

    public record Doc(String title, String url) {
    }

    public record LessonDetail(String track, String trackTitle, String level, String levelLabel, String slug,
            String key, String title, String summary, int minutes, String review, List<String> prerequisites,
            List<String> tags, String libraryTopic, List<Doc> docs, String bodyMdx, LessonSummary prev,
            LessonSummary next) {
    }

    public record MistakesPage(String track, String trackTitle, String level, String levelLabel, String mdx) {
    }

    public record PracticeSetDetail(String track, String trackTitle, String level, String levelLabel, String slug,
            String key, String title, String summary, List<PracticeItem> items) {
    }

    /** An item with where it lives, for the mistake notebook. */
    public record ItemWithLocation(PracticeItem item, String track, String level, String set, String setTitle) {
    }

    /** Every lesson and set key with its title, so dashboards can label progress without loading each page. */
    public record IndexEntry(String key, String kind, String track, String level, String title) {
    }
}
