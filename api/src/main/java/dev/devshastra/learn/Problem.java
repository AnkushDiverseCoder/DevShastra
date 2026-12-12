package dev.devshastra.learn;

import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * A practice problem as the public API shows it: no hidden expected outputs, no solutions.
 *
 * <p>{@code kind} decides how the browser runs it:
 * <ul>
 * <li>{@code code}: a program reads stdin and writes stdout (JavaScript, TypeScript, Python in the browser; Java and
 * C++ with the local runner);</li>
 * <li>{@code sql}: SQL on PGlite (PostgreSQL in the browser). Each test input is a data script run after
 * {@code schema}. In {@code query} mode the learner writes one read-only query and its rows are the output; in
 * {@code script} mode the learner's statements run first and the problem's check query produces the output;</li>
 * <li>{@code rest}: a program calls the REST sandbox (web/public/runner/rest-mock.mjs) and prints its answer. Each
 * test input is the sandbox's data (a JSON fixture), not stdin.</li>
 * </ul>
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record Problem(String key, String track, String level, String slug, int position, String title,
        String summary, String difficulty, String review, List<String> tags, String statement, String inputFormat,
        String outputFormat, List<String> constraints, List<Example> examples, List<String> hints, String approach,
        Complexity complexity, int timeMs, List<TrackDtos.Doc> docs, int tests, String kind, List<String> languages,
        Sql sql, String starter, Rest rest) {

    public static final String CODE = "code";
    public static final String SQL = "sql";
    public static final String REST = "rest";
    public static final List<String> KINDS = List.of(CODE, SQL, REST);

    /** Languages a submission may use, per kind. Java and C++ code problems are run with the local runner. */
    public static final Map<String, List<String>> LANGUAGES = Map.of(
            CODE, List.of("javascript", "typescript", "python", "java", "cpp"),
            SQL, List.of("sql"),
            REST, List.of("javascript", "typescript", "python"));

    /** Reference solution files, per kind. */
    public static final Map<String, Map<String, String>> SOLUTION_FILES = Map.of(
            CODE, Map.of("java", "Main.java", "python", "solution.py", "javascript", "solution.js", "cpp", "solution.cpp"),
            SQL, Map.of("sql", "solution.sql"),
            REST, Map.of("python", "solution.py", "javascript", "solution.js"));

    public record Example(int test, String input, String output, String explanation) {
    }

    public record Complexity(String time, String space) {
    }

    /**
     * SQL settings. {@code schema} runs before every test's data; {@code check} is the query that produces the output
     * in script mode. {@code columns} are the output's column names, shown as table headers (not graded).
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Sql(String mode, String schema, String check, boolean ordered, List<String> columns) {
    }

    /** REST settings: the sandbox's address and the endpoint the starter code calls first. */
    public record Rest(String base, String start) {
        public static final String BASE = "https://api.devshastra.test";
    }

    /** One hidden or example test as the loader reads it. */
    public record Test(int no, String input, String expected, boolean example) {
    }
}
