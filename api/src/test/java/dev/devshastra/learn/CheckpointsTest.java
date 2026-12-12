package dev.devshastra.learn;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** The gate rule must agree with the web app's copy: both read shared/gate-vectors.json. */
class CheckpointsTest {

    @Test
    void gateRuleMatchesTheSharedVectors() throws Exception {
        JsonNode root = JsonMapper.builder().build().readTree(Files.readString(Path.of("..", "shared", "gate-vectors.json")));
        int n = 0;
        for (JsonNode c : root.get("cases")) {
            List<Level> with = levels(c.get("checkpoints"));
            List<Level> passed = levels(c.get("passed"));
            Level level = Level.parse(c.get("level").asString()).orElseThrow();
            assertThat(Checkpoints.unlocked(with, passed, level)).as(c.get("name").asString())
                    .isEqualTo(c.get("unlocked").asBoolean());
            n++;
        }
        assertThat(n).isGreaterThanOrEqualTo(10);
    }

    private static List<Level> levels(JsonNode array) {
        return array.valueStream().map(v -> Level.parse(v.asString()).orElseThrow()).toList();
    }
}
