package dev.devshastra.learn;

import java.util.List;

/** Portal tracks parsed and validated from {@code content/tracks.yaml} and {@code content/tracks/}. */
public final class TrackBundle {

    private TrackBundle() {
    }

    public record TrackData(String slug, int position, String title, String tagline, String icon, int passMark,
            String roadmapMdx, List<String> librarySections, List<LevelData> levels) {
    }

    public record LevelData(Level level, String title, String summary, List<String> outcomes, String mistakesMdx,
            List<LessonData> lessons, List<SetData> sets, List<ProblemData> problems, CheckpointData checkpoint) {
    }

    /** A level's checkpoint: graded on the server, never served with its answers. Null when the level has none. */
    public record CheckpointData(String title, String summary, int minutes, List<PracticeItem> items) {
    }

    /** A problem with everything the loader read: the public part, the tests and the reference solutions. */
    public record ProblemData(Problem problem, List<Problem.Test> tests, java.util.Map<String, String> solutions) {
    }

    /** A readiness target: weighted tracks, each counted up to a level. */
    public record TargetData(String slug, int position, String title, String summary, List<TargetTrack> tracks) {
    }

    public record TargetTrack(String track, Level upTo, int weight) {
    }

    public record DocData(String title, String url) {
    }

    public record LessonData(String slug, int position, String title, String summary, int minutes, String review,
            List<String> prerequisites, List<String> tags, String libraryTopic, List<DocData> docs, String bodyMdx) {
    }

    public record SetData(String slug, int position, String title, String summary, List<PracticeItem> items) {
    }
}
