package dev.devshastra.learn;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import dev.devshastra.common.ApiExceptions;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class GradingTest {

    private final JsonMapper json = JsonMapper.builder().build();

    @Test
    void agreesWithSharedVectors() throws Exception {
        JsonNode root = json.readTree(Files.readString(Path.of("../shared/grading-vectors.json")));
        List<String> failures = new ArrayList<>();
        for (JsonNode c : root.get("cases")) {
            PracticeItem item = json.treeToValue(c.get("item"), PracticeItem.class);
            boolean got = Grading.isCorrect(item, c.get("answer"));
            if (got != c.get("correct").booleanValue()) {
                failures.add(c.get("note").asString() + ": expected " + c.get("correct") + " but got " + got);
            }
        }
        assertThat(failures).isEmpty();
        assertThat(root.get("cases").size()).isGreaterThanOrEqualTo(20);
    }

    @Test
    void rejectsAnswersOfTheWrongShape() {
        PracticeItem mcq = json.readValue("{\"type\":\"mcq\",\"options\":[\"a\",\"b\"],\"answer\":0}", PracticeItem.class);
        assertThatThrownBy(() -> Grading.isCorrect(mcq, json.readTree("{\"choice\":\"0\"}")))
                .isInstanceOf(ApiExceptions.BadRequest.class);
        PracticeItem blank = json.readValue("{\"type\":\"fill_blank\",\"prompt\":\"___ and ___\",\"blanks\":[[\"a\"],[\"b\"]]}",
                PracticeItem.class);
        assertThatThrownBy(() -> Grading.isCorrect(blank, json.readTree("{\"blanks\":[\"a\"]}")))
                .isInstanceOf(ApiExceptions.BadRequest.class);
    }

    @Test
    void normalizesOutput() {
        assertThat(Grading.normalizeOutput("\r\n a  \r\nb\t\n\n")).isEqualTo(" a\nb");
    }
}
