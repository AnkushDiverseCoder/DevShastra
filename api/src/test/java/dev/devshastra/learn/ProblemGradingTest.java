package dev.devshastra.learn;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;

import org.junit.jupiter.api.Test;

import dev.devshastra.common.ApiExceptions;
import dev.devshastra.learn.ProblemGrading.RunResult;

class ProblemGradingTest {

    private static final List<Problem.Test> TESTS = List.of(new Problem.Test(1, "", "1\n2", true),
            new Problem.Test(2, "", "3", false), new Problem.Test(3, "", "4", false));

    @Test
    void acceptsMatchingOutputIgnoringTrailingWhitespace() {
        ProblemGrading.Result r = ProblemGrading.grade(TESTS, List.of(new RunResult(1, "ok", "1 \r\n2\n\n", 10),
                new RunResult(2, "ok", "3", 30), new RunResult(3, "ok", "\n4", 20)));
        assertThat(r.verdict()).isEqualTo("accepted");
        assertThat(r.passed()).isEqualTo(3);
        assertThat(r.timeMs()).isEqualTo(30);
        assertThat(r.tests().getFirst().example()).isTrue();
    }

    @Test
    void theFirstFailingTestDecidesExceptForACompileError() {
        ProblemGrading.Result r = ProblemGrading.grade(TESTS, List.of(new RunResult(1, "ok", "1\n2", 1),
                new RunResult(2, "ok", "33", 1), new RunResult(3, "time_limit", "", 2000)));
        assertThat(r.verdict()).isEqualTo("wrong_answer");
        assertThat(r.tests()).extracting(ProblemGrading.TestVerdict::verdict)
                .containsExactly("accepted", "wrong_answer", "time_limit");

        ProblemGrading.Result ce = ProblemGrading.grade(TESTS, List.of(new RunResult(1, "ok", "1\n2", 1),
                new RunResult(2, "runtime_error", "", 1), new RunResult(3, "compile_error", "", 1)));
        assertThat(ce.verdict()).isEqualTo("compile_error");
    }

    @Test
    void missingTestsAreNotRunAndBadInputIsRejected() {
        ProblemGrading.Result r = ProblemGrading.grade(TESTS, List.of(new RunResult(1, "ok", "1\n2", 1)));
        assertThat(r.verdict()).isEqualTo("not_run");
        assertThat(r.passed()).isEqualTo(1);
        // Leading interior differences still count: "1\n 2" is not "1\n2".
        assertThat(ProblemGrading.grade(TESTS, List.of(new RunResult(1, "ok", "1\n 2", 1))).tests().getFirst()
                .verdict()).isEqualTo("wrong_answer");
        assertThatThrownBy(() -> ProblemGrading.grade(TESTS, List.of(new RunResult(1, "ok", "", 1),
                new RunResult(1, "ok", "", 1)))).isInstanceOf(ApiExceptions.BadRequest.class);
        assertThatThrownBy(() -> ProblemGrading.grade(TESTS, List.of(new RunResult(1, "passed", "", 1))))
                .isInstanceOf(ApiExceptions.BadRequest.class);
        assertThatThrownBy(() -> ProblemGrading.grade(TESTS, null)).isInstanceOf(ApiExceptions.BadRequest.class);
    }
}
