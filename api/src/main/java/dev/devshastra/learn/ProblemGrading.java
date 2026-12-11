package dev.devshastra.learn;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import dev.devshastra.common.ApiExceptions;

/**
 * Grades a submission. The browser runs the learner's code on every test input and posts what happened; this
 * class compares each output with the expected output, which only the server has. Output is compared after the
 * same normalisation as output-prediction items (line endings, trailing spaces, blank edge lines).
 */
public final class ProblemGrading {

    /** What the browser reports for one test run. */
    public record RunResult(int test, String status, String stdout, Integer timeMs) {
    }

    public record TestVerdict(int no, String verdict, Integer timeMs, boolean example) {
    }

    public record Result(String verdict, int passed, int total, Integer timeMs, List<TestVerdict> tests) {
        public boolean accepted() {
            return ACCEPTED.equals(verdict);
        }
    }

    public static final String ACCEPTED = "accepted";
    public static final String WRONG_ANSWER = "wrong_answer";
    public static final String NOT_RUN = "not_run";
    /** Statuses a browser runner can report. "ok" means the program finished; its output is then compared. */
    static final List<String> RUN_STATUSES = List.of("ok", "compile_error", "runtime_error", "time_limit", "output_limit");
    static final int MAX_STDOUT = 4 * 1024 * 1024;

    private ProblemGrading() {
    }

    public static Result grade(List<Problem.Test> tests, List<RunResult> results) {
        if (results == null || results.size() > tests.size()) {
            throw new ApiExceptions.BadRequest("Send one result per test.");
        }
        Map<Integer, RunResult> byTest = new HashMap<>();
        for (RunResult r : results) {
            if (r == null || r.status() == null || !RUN_STATUSES.contains(r.status())) {
                throw new ApiExceptions.BadRequest("Each result needs a status: " + String.join(", ", RUN_STATUSES) + ".");
            }
            if (r.stdout() != null && r.stdout().length() > MAX_STDOUT) {
                throw new ApiExceptions.BadRequest("Output is limited to 4 MB per test.");
            }
            if (byTest.put(r.test(), r) != null) {
                throw new ApiExceptions.BadRequest("Test " + r.test() + " was sent twice.");
            }
        }
        List<TestVerdict> verdicts = new ArrayList<>();
        int passed = 0;
        int maxTime = -1;
        String overall = null;
        for (Problem.Test t : tests) {
            RunResult r = byTest.get(t.no());
            String v;
            if (r == null) {
                v = NOT_RUN;
            } else if (!"ok".equals(r.status())) {
                v = r.status();
            } else if (Grading.normalizeOutput(r.stdout() == null ? "" : r.stdout()).equals(t.expected())) {
                v = ACCEPTED;
            } else {
                v = WRONG_ANSWER;
            }
            if (ACCEPTED.equals(v)) {
                passed++;
            } else if (overall == null || "compile_error".equals(v)) {
                overall = v; // first failing test decides, except that a compile error explains everything
            }
            Integer time = r == null || r.timeMs() == null ? null : Math.max(0, r.timeMs());
            if (time != null) {
                maxTime = Math.max(maxTime, time);
            }
            verdicts.add(new TestVerdict(t.no(), v, time, t.example()));
        }
        return new Result(overall == null ? ACCEPTED : overall, passed, tests.size(), maxTime < 0 ? null : maxTime,
                verdicts);
    }
}
