package dev.devshastra.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import dev.devshastra.security.TokenIssuer;

/** New content is on the public site as soon as it is created: no draft, no approval, no quality gate. */
@SpringBootTest(properties = {
        "spring.datasource.url=${TEST_DB_URL:jdbc:postgresql://localhost:5432/devshastra_test}",
        "devshastra.content.seed-if-empty=false",
        "devshastra.web.site-url=http://localhost:3000",
        "devshastra.web.internal-url=http://localhost:9",
})
@AutoConfigureMockMvc
class AdminLiveContentTest {

    private static final String TOPIC = """
            {"slug":"live-topic","title":"Live topic","summary":"s","position":1,"readMinutes":5,"lessonMdx":"Hello",
             "cheatsheetMdx":"","prerequisites":[],"tags":[],"docs":[]}""";

    @Autowired
    MockMvc mvc;
    @Autowired
    JdbcClient jdbc;
    @Autowired
    TokenIssuer tokens;

    private String bearer;
    private long sectionId;

    @BeforeEach
    void setUp() {
        cleanUp();
        bearer = "Bearer " + tokens.issue("admin", "pwd").token();
        sectionId = jdbc.sql("""
                insert into section (id, slug, title, position) values (nextval('section_seq'), 'live-test', 'Live test', 900)
                returning id""").query(Long.class).single();
    }

    @AfterEach
    void cleanUp() {
        jdbc.sql("delete from topic where section_id in (select id from section where slug = 'live-test')").update();
        jdbc.sql("delete from section where slug = 'live-test'").update();
    }

    @Test
    void anUnfinishedTopicIsLiveAtOnceAndCanBeHidden() throws Exception {
        String created = mvc.perform(post("/api/admin/sections/" + sectionId + "/topics").header("Authorization", bearer)
                .contentType(MediaType.APPLICATION_JSON).content(TOPIC))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PUBLISHED"))
                .andExpect(jsonPath("$.issues").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        int id = JsonPath.read(created, "$.id");
        String page = "/api/topics/live-test/live-topic";
        mvc.perform(get(page)).andExpect(status().isOk());

        // A live page is protected from a stray delete; hiding it takes it off the site.
        mvc.perform(delete("/api/admin/topics/" + id).header("Authorization", bearer)).andExpect(status().isConflict());
        setStatus(id, "DRAFT");
        mvc.perform(get(page)).andExpect(status().isNotFound());
        setStatus(id, "PUBLISHED");
        mvc.perform(get(page)).andExpect(status().isOk());
    }

    @Test
    void theDatabaseDefaultIsLive() {
        assertThat(jdbc.sql("""
                insert into topic (id, section_id, slug, title, position)
                values (nextval('topic_seq'), :s, 'by-sql', 'By SQL', 2) returning status""")
                .param("s", sectionId).query(String.class).single()).isEqualTo("PUBLISHED");
    }

    private void setStatus(int id, String status) throws Exception {
        mvc.perform(post("/api/admin/topics/" + id + "/status").header("Authorization", bearer)
                .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"" + status + "\"}"))
                .andExpect(status().isOk());
    }
}
