package dev.devshastra.learn;

import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.annotation.JsonInclude;

/** A coding problem as the public API shows it: no hidden tests, no solutions. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record Problem(String key, String track, String level, String slug, int position, String title,
        String summary, String difficulty, String review, List<String> tags, String statement, String inputFormat,
        String outputFormat, List<String> constraints, List<Example> examples, List<String> hints, String approach,
        Complexity complexity, int timeMs, List<TrackDtos.Doc> docs, int tests) {

    /** Languages the site runs in the browser, and the ones with reference solutions. */
    public static final List<String> RUNNABLE = List.of("javascript", "typescript", "python");
    public static final Map<String, String> SOLUTION_FILES = Map.of(
            "java", "Main.java", "python", "solution.py", "javascript", "solution.js", "cpp", "solution.cpp");

    public record Example(int test, String input, String output, String explanation) {
    }

    public record Complexity(String time, String space) {
    }

    /** One hidden or example test as the loader reads it. */
    public record Test(int no, String input, String expected, boolean example) {
    }
}
