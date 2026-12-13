package dev.devshastra.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** Oversized bodies are refused before any controller parses them. */
@SpringBootTest(properties = {
        "spring.datasource.url=${TEST_DB_URL:jdbc:postgresql://localhost:5432/devshastra_test}",
        "devshastra.content.seed-if-empty=false",
        "devshastra.web.site-url=http://localhost:3000",
        "devshastra.web.internal-url=http://localhost:9",
})
@AutoConfigureMockMvc
class RequestSizeLimitTest {

    @Autowired
    MockMvc mvc;

    private static byte[] json(int bytes) {
        byte[] b = new byte[bytes];
        java.util.Arrays.fill(b, (byte) ' ');
        b[0] = '{';
        b[bytes - 1] = '}';
        return b;
    }

    @Test
    void refusesBodiesOverTheLimit() throws Exception {
        mvc.perform(post("/api/learn/mocks/anything/grade").contentType(MediaType.APPLICATION_JSON)
                .content(json(3 * 1024 * 1024))).andExpect(status().isContentTooLarge());
        // The merge gets more room: this one passes the filter and stops at sign-in instead.
        int merge = mvc.perform(post("/api/me/merge").contentType(MediaType.APPLICATION_JSON)
                .content(json(3 * 1024 * 1024))).andReturn().getResponse().getStatus();
        assertThat(merge).isNotEqualTo(413);
        mvc.perform(post("/api/me/merge").contentType(MediaType.APPLICATION_JSON)
                .content(json(17 * 1024 * 1024))).andExpect(status().isContentTooLarge());
    }

    @Test
    void limitsByPath() {
        assertThat(RequestSizeLimitFilter.limitFor("/api/me/merge")).isEqualTo(RequestSizeLimitFilter.MERGE_LIMIT);
        assertThat(RequestSizeLimitFilter.limitFor("/api/me/plan")).isEqualTo(RequestSizeLimitFilter.DEFAULT_LIMIT);
    }
}
