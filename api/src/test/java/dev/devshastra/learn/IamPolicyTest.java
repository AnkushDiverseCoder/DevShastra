package dev.devshastra.learn;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** The evaluator must agree with the web app's copy: both read shared/iam-vectors.json. */
class IamPolicyTest {

    @Test
    void followsTheSharedVectors() throws Exception {
        JsonNode root = JsonMapper.builder().build().readTree(Files.readString(Path.of("..", "shared", "iam-vectors.json")));
        for (JsonNode c : root.get("cases")) {
            String name = c.get("name").asString();
            if (c.has("error")) {
                assertThatThrownBy(() -> IamPolicy.evaluate(c.get("scenario"))).as(name)
                        .isInstanceOf(IamPolicy.Invalid.class).hasMessageContaining(c.get("error").asString());
                continue;
            }
            IamPolicy.Result r = IamPolicy.evaluate(c.get("scenario"));
            JsonNode e = c.get("expect");
            assertThat(r.decision()).as(name).isEqualTo(e.get("decision").asString());
            assertThat(r.reason()).as(name).isEqualTo(e.get("reason").asString());
            assertThat(r.by()).as(name).isEqualTo(e.get("by").isNull() ? null : e.get("by").asString());
        }
    }
}
