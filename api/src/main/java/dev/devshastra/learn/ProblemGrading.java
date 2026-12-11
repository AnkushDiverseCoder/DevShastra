package dev.devshastra.learn;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import dev.devshastra.common.ApiExceptions;

/**
 * Grades a submission. The browser runs the learner's code on every test input and posts what happened; this
 * class compares each output with the expected output, which only the server has. Output is compared after the
 * same normalisation as output-prediction items (line endings, trailing spaces, blank edge lines).
 *
 * <p>The browser may send {@code sha256} (hex SHA-256 of the normalised output, UTF-8) instead of {@code stdout}.
 * That keeps large outputs off the wire and lets guests keep submissions on their device for a later merge.
 */
public final class ProblemGrading {

    /** What the browser reports for one test run. */
    public record RunResult(int test, String status, String stdout, String sha256, Integer timeMs) {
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
            if (r.sha256() != null && !r.sha256().matches("[0-9a-f]{64}")) {
                throw new ApiExceptions.BadRequest("sha256 must be 64 lowercase hex digits.");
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
            } else if (r.sha256() != null ? r.sha256().equals(sha256(t.expected()))
                    : Grading.normalizeOutput(r.stdout() == null ? "" : r.stdout()).equals(t.expected())) {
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

    static String sha256(String text) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
