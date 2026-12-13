package dev.devshastra.learn;

import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.annotation.JsonInclude;

import tools.jackson.databind.JsonNode;

/** Mock tests: the stored definition, what the browser sees, what it sends back, and the graded review. */
public final class Mock {

    private Mock() {
    }

    // ---- Definition (from content/mocks/NN-slug.yaml or the composer) ----

    /**
     * A section. {@code minutes} is set when sections are timed separately. Each question is worth
     * {@code questionMarks}; each problem is worth {@code problemMarks}, scaled by the share of tests passed.
     */
    public record Section(String title, Integer minutes, double questionMarks, int targetSeconds,
            List<PracticeItem> items, List<String> problems, double problemMarks) {
    }

    /** {@code negative}: the share of a question's marks lost for a wrong answer (blank answers lose nothing). */
    public record Definition(String slug, int position, String track, String title, String summary, int minutes,
            double negative, boolean timed, List<Section> sections) {

        public int questionCount() {
            return sections.stream().mapToInt(s -> s.items().size()).sum();
        }

        public int problemCount() {
            return sections.stream().mapToInt(s -> s.problems().size()).sum();
        }

        public double maxScore() {
            return sections.stream().mapToDouble(s -> s.items().size() * s.questionMarks()
                    + s.problems().size() * s.problemMarks()).sum();
        }
    }

    public record SpeedTarget(String topic, String label, int seconds) {
    }

    // ---- Public views ----

    public record SectionSummary(String title, Integer minutes, int questions, int problems, double marks) {
    }

    public record Summary(String slug, String track, String trackTitle, String title, String summary, int minutes,
            double negative, boolean timed, int questions, int problems, double maxScore,
            List<SectionSummary> sections) {
    }

    /** A question without its answer or explanation. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Question(String id, String type, String prompt, String code, String codeLang, List<String> options,
            Integer blanks, String topic) {
    }

    public record SectionView(String title, Integer minutes, double questionMarks, int targetSeconds,
            List<Question> questions, List<Problem> problems, double problemMarks) {
    }

    public record View(String slug, String track, String trackTitle, String title, String summary, int minutes,
            double negative, boolean timed, double maxScore, List<SectionView> sections) {
    }

    // ---- Submission ----

    /** One problem's runs, as the browser reports them for a normal submission. */
    public record ProblemRun(String lang, List<ProblemGrading.RunResult> results) {
    }

    /**
     * answers: item id → answer (same shapes as practice). timesMs: item id → time spent on it. problems: problem key
     * → runs. sectionMs: time used per section, in order. totalMs: time from start to submit, as the browser saw it.
     */
    public record Submission(Map<String, JsonNode> answers, Map<String, Integer> timesMs,
            Map<String, ProblemRun> problems, List<Integer> sectionMs, Integer totalMs, boolean autoSubmitted) {
    }

    // ---- Review ----

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record QuestionReview(int section, PracticeItem item, JsonNode answer, String verdict, double marks,
            double maxMarks, Integer timeMs, int targetSeconds) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ProblemReview(int section, String key, String title, String kind, String verdict, int passed,
            int total, double marks, double maxMarks) {
    }

    public record SectionReview(String title, double score, double maxScore, int correct, int wrong, int skipped,
            Integer timeMs, Integer limitMs) {
    }

    /** Seconds per question for one topic in this mock, against the target. */
    public record TopicReview(String topic, int questions, int correct, Integer avgSeconds, int targetSeconds) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Review(String slug, String title, String track, double negative, double score, double maxScore,
            int correct, int wrong, int skipped, boolean autoSubmitted, boolean late, Integer totalMs, int limitMs,
            List<SectionReview> sections, List<QuestionReview> questions, List<ProblemReview> problems,
            List<TopicReview> topics, Long attemptId) {
    }
}
