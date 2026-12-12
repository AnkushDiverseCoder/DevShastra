package dev.devshastra.learn;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** SM-2 must agree with the web app's copy: both read shared/srs-vectors.json. */
class SrsTest {

    @Test
    void followsTheSharedVectors() throws Exception {
        JsonNode root = JsonMapper.builder().build().readTree(Files.readString(Path.of("..", "shared", "srs-vectors.json")));
        for (JsonNode c : root.get("cases")) {
            Instant now = Instant.parse("2026-12-12T09:00:00Z");
            Srs.Card card = null;
            int step = 0;
            for (JsonNode q : c.get("qualities")) {
                card = Srs.next(card, q.asInt(), now);
                JsonNode exp = c.get("after").get(step++);
                String at = c.get("name").asString() + " step " + step;
                assertThat(card.ease()).as(at).isCloseTo(exp.get("ease").asDouble(), within(1e-9));
                assertThat(card.intervalDays()).as(at).isEqualTo(exp.get("interval").asInt());
                assertThat(card.reps()).as(at).isEqualTo(exp.get("reps").asInt());
                assertThat(card.dueAt()).as(at).isEqualTo(now.plus(Duration.ofDays(card.intervalDays())));
                now = now.plus(Duration.ofDays(1));
            }
        }
    }

    @Test
    void qualityFromAnAnswer() {
        assertThat(Srs.quality(true, null)).isEqualTo(4);
        assertThat(Srs.quality(false, null)).isEqualTo(1);
        assertThat(Srs.quality(true, 5)).isEqualTo(5);
    }
}
