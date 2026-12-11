package dev.devshastra.learn;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import dev.devshastra.learn.TrackBundle.LessonData;
import dev.devshastra.learn.TrackBundle.LevelData;
import dev.devshastra.learn.TrackBundle.SetData;
import dev.devshastra.learn.TrackBundle.TrackData;
import jakarta.servlet.http.Cookie;
import tools.jackson.databind.json.JsonMapper;

/**
 * The learner API end to end against PostgreSQL (database devshastra_test locally, a service in CI).
 */
@SpringBootTest(properties = {
        "spring.datasource.url=${TEST_DB_URL:jdbc:postgresql://localhost:5432/devshastra_test}",
        "devshastra.content.seed-if-empty=false",
        "devshastra.web.site-url=http://localhost:3000",
        "devshastra.web.internal-url=http://localhost:9",
})
@AutoConfigureMockMvc
class LearnerApiTest {

    private static final String ORIGIN = "http://localhost:3000";

    @Autowired
    MockMvc mvc;
    @Autowired
    TrackStore tracks;
    @Autowired
    LearnerStore learners;
    @Autowired
    LearnerSessions sessions;
    @Autowired
    TransactionTemplate tx;
    @Autowired
    JdbcClient jdbc;
    @Autowired
    JsonMapper json;

    private Cookie session;
    private UUID learnerId;

    @BeforeEach
    void setUp() {
        PracticeItem mcq = json.readValue("""
                {"id":"t-mcq","type":"mcq","prompt":"Pick b","options":["a","b"],"answer":1,"explanation":"x",
                 "docs":"https://www.postgresql.org/docs/current/","review":"verified","tags":["select"]}""",
                PracticeItem.class);
        PracticeItem blank = json.readValue("""
                {"id":"t-blank","type":"fill_blank","prompt":"Use ___.","blanks":[["HAVING"]],"explanation":"x",
                 "docs":"https://www.postgresql.org/docs/current/","review":"verified","topic":"grouping"}""",
                PracticeItem.class);
        LessonData lesson = new LessonData("first", 1, "First", "s", 5, "verified", List.of(), List.of(), null,
                List.of(), "body");
        List<LevelData> levels = List.of(
                new LevelData(Level.BASIC, "Basic", "s", List.of(), "", List.of(lesson),
                        List.of(new SetData("warm-up", 1, "Warm-up", "", List.of(mcq, blank)))),
                new LevelData(Level.INTERMEDIATE, "Intermediate", "s", List.of(), "", List.of(), List.of()),
                new LevelData(Level.ADVANCED, "Advanced", "s", List.of(), "", List.of(), List.of()),
                new LevelData(Level.INTERVIEW, "Interview-ready", "s", List.of(), "", List.of(), List.of()));
        tx.executeWithoutResult(s -> tracks.replaceAll(List.of(new TrackData("t", 1, "Test", "", "book", 70, "r",
                List.of(), levels))));
        jdbc.sql("delete from learner").update();
        LearnerStore.Learner l = tx.execute(s -> learners.create("Asha", "google", "sub-" + UUID.randomUUID()));
        learnerId = l.id();
        session = new Cookie(LearnerSessions.SESSION_COOKIE, sessions.sessionCookie(learnerId).getValue());
    }

    private MockHttpServletRequestBuilder signedIn(MockHttpServletRequestBuilder b) {
        return b.cookie(session).header("Origin", ORIGIN).contentType(MediaType.APPLICATION_JSON);
    }

    @Test
    void requiresASessionAndTheSiteOrigin() throws Exception {
        mvc.perform(get("/api/me")).andExpect(status().isNoContent());
        mvc.perform(get("/api/me").cookie(new Cookie(LearnerSessions.SESSION_COOKIE, "forged")))
                .andExpect(status().isNoContent())
                .andExpect(header().string("Set-Cookie", org.hamcrest.Matchers.containsString("Max-Age=0")));
        mvc.perform(get("/api/me/mistakes")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/me/attempts").cookie(session).contentType(MediaType.APPLICATION_JSON)
                .content("{\"itemKey\":\"t-mcq\",\"answer\":{\"choice\":1}}")).andExpect(status().isForbidden());
        mvc.perform(post("/api/me/attempts").cookie(session).header("Origin", "https://evil.example")
                .contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isForbidden());
        mvc.perform(get("/api/me").cookie(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.displayName").value("Asha"))
                .andExpect(jsonPath("$.profile.signInMethods[0]").value("google"));
    }

    @Test
    void gradesAttemptsOnTheServerAndKeepsAMistakeNotebook() throws Exception {
        // The client claims nothing about correctness; the server grades.
        mvc.perform(signedIn(post("/api/me/attempts")).content("{\"itemKey\":\"t-mcq\",\"answer\":{\"choice\":0},\"timeMs\":2500}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.correct").value(false));
        mvc.perform(signedIn(post("/api/me/attempts")).content("{\"itemKey\":\"t-mcq\",\"answer\":{\"choice\":0}}"))
                .andExpect(jsonPath("$.correct").value(false));
        mvc.perform(get("/api/me/mistakes").cookie(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].itemKey").value("t-mcq"))
                .andExpect(jsonPath("$[0].wrongCount").value(2))
                .andExpect(jsonPath("$[0].topic").value("select"))
                .andExpect(jsonPath("$[0].item.setTitle").value("Warm-up"))
                .andExpect(jsonPath("$[0].lastRightAt").doesNotExist());
        mvc.perform(signedIn(post("/api/me/attempts")).content("{\"itemKey\":\"t-mcq\",\"answer\":{\"choice\":1}}"))
                .andExpect(jsonPath("$.correct").value(true));
        mvc.perform(get("/api/me/mistakes").cookie(session)).andExpect(jsonPath("$[0].lastRightAt").exists());

        mvc.perform(signedIn(patch("/api/me/mistakes")).content("{\"itemKey\":\"t-mcq\",\"note\":\"Read the options\",\"resolved\":true}"))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/me/mistakes").cookie(session)).andExpect(content().json("[]"));
        mvc.perform(get("/api/me/mistakes?open=false").cookie(session))
                .andExpect(jsonPath("$[0].note").value("Read the options"));
        // A new wrong answer reopens it.
        mvc.perform(signedIn(post("/api/me/attempts")).content("{\"itemKey\":\"t-mcq\",\"answer\":{\"choice\":0}}"));
        mvc.perform(get("/api/me/mistakes").cookie(session)).andExpect(jsonPath("$[0].wrongCount").value(3));

        mvc.perform(signedIn(post("/api/me/attempts")).content("{\"itemKey\":\"nope\",\"answer\":{\"choice\":0}}"))
                .andExpect(status().isNotFound());
        mvc.perform(signedIn(post("/api/me/attempts")).content("{\"itemKey\":\"t-blank\",\"answer\":{\"choice\":0}}"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/me").cookie(session)).andExpect(jsonPath("$.items.t-mcq.tries").value(4))
                .andExpect(jsonPath("$.openMistakes").value(1));
    }

    @Test
    void tracksLessonsBookmarksAndNotes() throws Exception {
        mvc.perform(signedIn(put("/api/me/progress")).content("{\"lessonKey\":\"t/basic/first\",\"status\":\"completed\"}"))
                .andExpect(jsonPath("$['t/basic/first']").value("completed"));
        mvc.perform(signedIn(put("/api/me/progress")).content("{\"lessonKey\":\"t/basic/missing\",\"status\":\"completed\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(signedIn(put("/api/me/bookmarks")).content("{\"lessonKey\":\"t/basic/first\",\"on\":true}"))
                .andExpect(jsonPath("$[0]").value("t/basic/first"));
        mvc.perform(signedIn(put("/api/me/notes")).content("{\"lessonKey\":\"t/basic/first\",\"body\":\"  NULL is not a value  \"}"))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/me/notes?lesson=t/basic/first").cookie(session))
                .andExpect(jsonPath("$[0].body").value("NULL is not a value"));
        mvc.perform(signedIn(put("/api/me/notes")).content("{\"lessonKey\":\"t/basic/first\",\"body\":\"\"}"));
        mvc.perform(get("/api/me/notes").cookie(session)).andExpect(content().json("[]"));
    }

    @Test
    void mergesGuestProgressAndRegradesAttempts() throws Exception {
        mvc.perform(signedIn(put("/api/me/progress")).content("{\"lessonKey\":\"t/basic/first\",\"status\":\"completed\"}"));
        String body = """
                {"lessons": {"t/basic/first": "in_progress", "t/basic/ghost": "completed"},
                 "bookmarks": ["t/basic/first"],
                 "notes": {"t/basic/first": "guest note"},
                 "attempts": [
                   {"itemKey": "t-blank", "answer": {"blanks": ["having"]}, "timeMs": 900, "at": "2026-12-10T10:00:00Z"},
                   {"itemKey": "t-mcq", "answer": {"choice": 0}, "at": "2026-12-10T10:01:00Z", "correct": true},
                   {"itemKey": "t-mcq", "answer": {"choice": 1}, "at": "2999-01-01T00:00:00Z"}
                 ]}""";
        mvc.perform(signedIn(post("/api/me/merge")).content(body)).andExpect(status().isOk())
                .andExpect(jsonPath("$.lessons").value(1)).andExpect(jsonPath("$.attempts").value(2))
                .andExpect(jsonPath("$.skipped").value(2));
        mvc.perform(get("/api/me").cookie(session))
                .andExpect(jsonPath("$.progress['t/basic/first']").value("completed")) // never downgraded
                .andExpect(jsonPath("$.items.t-mcq.lastCorrect").value(false)) // the client's "correct" is ignored
                .andExpect(jsonPath("$.items.t-blank.lastCorrect").value(true))
                .andExpect(jsonPath("$.noteKeys[0]").value("t/basic/first"));
    }

    @Test
    void exportsAndDeletesEverything() throws Exception {
        mvc.perform(signedIn(post("/api/me/attempts")).content("{\"itemKey\":\"t-mcq\",\"answer\":{\"choice\":0}}"));
        mvc.perform(get("/api/me/export").cookie(session)).andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", org.hamcrest.Matchers.containsString("attachment")))
                .andExpect(jsonPath("$.attempts[0].itemKey").value("t-mcq"))
                .andExpect(jsonPath("$.mistakes[0].itemKey").value("t-mcq"));
        mvc.perform(get("/api/me/export.csv?part=attempts").cookie(session)).andExpect(status().isOk())
                .andExpect(content().string(org.hamcrest.Matchers.startsWith("item_key,correct,time_ms,at\nt-mcq,false,")));

        mvc.perform(signedIn(delete("/api/me"))).andExpect(status().isNoContent())
                .andExpect(header().string("Set-Cookie", org.hamcrest.Matchers.containsString("Max-Age=0")));
        assertThat(jdbc.sql("select count(*) from attempt").query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from mistake").query(Integer.class).single()).isZero();
        mvc.perform(get("/api/me").cookie(session)).andExpect(status().isNoContent());
        mvc.perform(get("/api/me/notes").cookie(session)).andExpect(status().isUnauthorized());
    }

    @Test
    void csvCellsCannotRunAsFormulas() {
        assertThat(MeController.cell("=1+1")).isEqualTo("'=1+1");
        assertThat(MeController.cell("a,\"b\"")).isEqualTo("\"a,\"\"b\"\"\"");
    }

    @Test
    void signInHelpersRejectUnsafeInput() {
        assertThat(LearnerAuthController.safeNext("//evil.example")).isEqualTo("/learn");
        assertThat(LearnerAuthController.safeNext("https://evil.example")).isEqualTo("/learn");
        assertThat(LearnerAuthController.safeNext("/learn/database")).isEqualTo("/learn/database");
        assertThat(LearnerAuthController.displayName("  Asha   K  ")).isEqualTo("Asha K");
        assertThat(LearnerAuthController.displayName("<b>x</b>")).isEqualTo("bx/b");
    }
}
