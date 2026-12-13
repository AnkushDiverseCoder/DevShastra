package dev.devshastra.learn;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import dev.devshastra.learn.TrackBundle.LevelData;
import dev.devshastra.learn.TrackBundle.ProblemData;
import dev.devshastra.learn.TrackBundle.SetData;
import dev.devshastra.learn.TrackBundle.TrackData;
import jakarta.servlet.http.Cookie;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Mock tests end to end: view without answers, negative marking, partial problem marks, attempts, composer. */
@SpringBootTest(properties = {
        "spring.datasource.url=${TEST_DB_URL:jdbc:postgresql://localhost:5432/devshastra_test}",
        "devshastra.content.seed-if-empty=false",
        "devshastra.web.site-url=http://localhost:3000",
        "devshastra.web.internal-url=http://localhost:9",
})
@AutoConfigureMockMvc
class MockApiTest {

    private static final String ORIGIN = "http://localhost:3000";
    private static final String SHA_4 = ProblemGrading.sha256("4");

    @Autowired
    MockMvc mvc;
    @Autowired
    TrackStore tracks;
    @Autowired
    MockStore mocks;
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

    private PracticeItem mcq(String id, int answer, String topic) {
        return json.readValue("""
                {"id":"%s","type":"mcq","prompt":"Pick","options":["a","b","c","d"],"answer":%d,"explanation":"why",
                 "docs":"https://www.postgresql.org/docs/current/","review":"verified","topic":"%s"}"""
                .formatted(id, answer, topic), PracticeItem.class);
    }

    @BeforeEach
    void setUp() {
        Problem doubler = new Problem("mt/basic/doubler", "mt", "basic", "doubler", 1, "Doubler", "s", "easy",
                "verified", List.of(), "Print 2n.", "n", "2n", List.of(), List.of(new Problem.Example(1, "2\n", "4", "")),
                List.of("h1", "h2", "h3"), "a", new Problem.Complexity("O(1)", "O(1)"), 2000,
                List.of(new TrackDtos.Doc("d", "https://docs.python.org/3/")), 2, Problem.CODE,
                Problem.LANGUAGES.get(Problem.CODE), null, null, null);
        ProblemData problem = new ProblemData(doubler, List.of(new Problem.Test(1, "2\n", "4", true),
                new Problem.Test(2, "5\n", "10", false)), Map.of("python", "print(2 * int(input()))"));
        List<PracticeItem> pool = List.of(mcq("mt-1", 0, "ratio"), mcq("mt-2", 1, "ratio"), mcq("mt-3", 2, "speed"),
                mcq("mt-4", 3, "speed"));
        List<LevelData> levels = List.of(
                new LevelData(Level.BASIC, "Basic", "s", List.of(), "", List.of(),
                        List.of(new SetData("set", 1, "Set", "", pool)), List.of(problem), null),
                new LevelData(Level.INTERMEDIATE, "Intermediate", "s", List.of(), "", List.of(), List.of(), List.of(), null),
                new LevelData(Level.ADVANCED, "Advanced", "s", List.of(), "", List.of(), List.of(), List.of(), null),
                new LevelData(Level.INTERVIEW, "Interview-ready", "s", List.of(), "", List.of(), List.of(), List.of(), null));
        Mock.Definition def = new Mock.Definition("sample", 1, "mt", "Sample mock", "s", 3, 0.25, true, List.of(
                new Mock.Section("Aptitude", 2, 2, 30, pool.subList(0, 3), List.of(), 10),
                new Mock.Section("Coding", 1, 0, 60, List.of(), List.of("mt/basic/doubler"), 10)));
        tx.executeWithoutResult(s -> {
            tracks.replaceAll(List.of(new TrackData("mt", 1, "Mock track", "", "book", 70, "r", List.of(), levels)));
            mocks.replaceAll(List.of(def), List.of(new Mock.SpeedTarget("ratio", "Ratios", 20)));
        });
        jdbc.sql("delete from learner").update();
        UUID id = tx.execute(s -> learners.create("Asha", "google", "sub-" + UUID.randomUUID())).id();
        session = new Cookie(LearnerSessions.SESSION_COOKIE, sessions.sessionCookie(id).getValue());
    }

    private MockHttpServletRequestBuilder signedIn(MockHttpServletRequestBuilder b) {
        return b.cookie(session).header("Origin", ORIGIN).contentType(MediaType.APPLICATION_JSON);
    }

    /** mt-1 right (+2), mt-2 wrong (−0.5), mt-3 blank (0); doubler passes 1 of 2 tests (+5). */
    private static final String SUBMISSION = """
            {"answers":{"mt-1":{"choice":0},"mt-2":{"choice":0},"mt-3":{}},
             "timesMs":{"mt-1":12000,"mt-2":30000,"mt-3":4000},
             "problems":{"mt/basic/doubler":{"lang":"python","results":[
               {"test":1,"status":"ok","sha256":"%s"},{"test":2,"status":"ok","sha256":"%s"}]}},
             "sectionMs":[60000,30000],"totalMs":90000,"autoSubmitted":false}"""
            .formatted(SHA_4, ProblemGrading.sha256("11"));

    @Test
    void listsAndShowsMocksWithoutAnswers() throws Exception {
        mvc.perform(get("/api/learn/mocks")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].slug").value("sample"))
                .andExpect(jsonPath("$[0].questions").value(3))
                .andExpect(jsonPath("$[0].problems").value(1))
                .andExpect(jsonPath("$[0].maxScore").value(16.0))
                .andExpect(jsonPath("$[0].trackTitle").value("Mock track"));
        mvc.perform(get("/api/learn/mocks/sample")).andExpect(status().isOk())
                .andExpect(jsonPath("$.sections[0].questions.length()").value(3))
                .andExpect(jsonPath("$.sections[0].questions[0].answer").doesNotExist())
                .andExpect(jsonPath("$.sections[0].questions[0].explanation").doesNotExist())
                .andExpect(jsonPath("$.sections[1].problems[0].key").value("mt/basic/doubler"));
        mvc.perform(get("/api/learn/mocks/nope")).andExpect(status().isNotFound());
        mvc.perform(get("/api/learn/speed-targets")).andExpect(jsonPath("$[0].topic").value("ratio"));
        mvc.perform(get("/api/learn/speed/drill?topic=speed&count=5")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.targetSeconds").value(60))
                .andExpect(jsonPath("$.items[0].answer").exists());
        mvc.perform(get("/api/learn/speed/drill?topic=ratio&count=1")).andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.targetSeconds").value(20));
        mvc.perform(get("/api/learn/speed/drill?topic=none")).andExpect(status().isNotFound());
        mvc.perform(get("/api/learn/speed/drill?topic=ratio&count=99")).andExpect(status().isBadRequest());
    }

    @Test
    void guestGradingUsesNegativeMarksAndPartialProblemMarks() throws Exception {
        mvc.perform(post("/api/learn/mocks/sample/grade").contentType(MediaType.APPLICATION_JSON).content(SUBMISSION))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(6.5))
                .andExpect(jsonPath("$.maxScore").value(16.0))
                .andExpect(jsonPath("$.correct").value(1))
                .andExpect(jsonPath("$.wrong").value(1))
                .andExpect(jsonPath("$.skipped").value(1))
                .andExpect(jsonPath("$.questions[1].marks").value(-0.5))
                .andExpect(jsonPath("$.questions[1].item.answer").value(1))
                .andExpect(jsonPath("$.questions[0].targetSeconds").value(20))
                .andExpect(jsonPath("$.questions[2].targetSeconds").value(30))
                .andExpect(jsonPath("$.problems[0].passed").value(1))
                .andExpect(jsonPath("$.problems[0].marks").value(5.0))
                .andExpect(jsonPath("$.sections[0].score").value(1.5))
                .andExpect(jsonPath("$.topics[0].topic").value("ratio"))
                .andExpect(jsonPath("$.topics[0].avgSeconds").value(21))
                .andExpect(jsonPath("$.late").value(false));
        // Java runs need the local runner, which a mock does not offer.
        mvc.perform(post("/api/learn/mocks/sample/grade").contentType(MediaType.APPLICATION_JSON)
                .content(SUBMISSION.replace("\"python\"", "\"java\""))).andExpect(status().isBadRequest());
    }

    @Test
    void signedInAttemptsAreStoredOnceAndReviewedLater() throws Exception {
        mvc.perform(post("/api/me/mocks/sample/start").cookie(session).contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isForbidden()); // no Origin
        MvcResult started = mvc.perform(signedIn(post("/api/me/mocks/sample/start"))).andExpect(status().isOk())
                .andReturn();
        long attempt = json.readTree(started.getResponse().getContentAsString()).get("attemptId").asLong();
        mvc.perform(signedIn(post("/api/me/mocks/attempts/" + attempt + "/submit")).content(SUBMISSION))
                .andExpect(status().isOk()).andExpect(jsonPath("$.score").value(6.5))
                .andExpect(jsonPath("$.attemptId").value(attempt));
        mvc.perform(signedIn(post("/api/me/mocks/attempts/" + attempt + "/submit")).content(SUBMISSION))
                .andExpect(status().isConflict());
        mvc.perform(get("/api/me/mocks/attempts").cookie(session)).andExpect(jsonPath("$[0].id").value(attempt))
                .andExpect(jsonPath("$[0].score").value(6.5));
        mvc.perform(get("/api/me/mocks/attempts/" + attempt).cookie(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.questions[0].verdict").value("right"))
                .andExpect(jsonPath("$.sections[1].score").value(5.0));
        // Mock answers count towards speed by topic.
        mvc.perform(get("/api/me/stats").cookie(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.speed[0].topic").value("ratio"))
                .andExpect(jsonPath("$.speed[0].avgSeconds").value(21));
        // The data export carries the attempt with its answers, in JSON and CSV.
        mvc.perform(get("/api/me/export").cookie(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.mockAttempts[0].mock").value("sample"))
                .andExpect(jsonPath("$.mockAttempts[0].score").value(6.5))
                .andExpect(jsonPath("$.mockAttempts[0].answers").isMap());
        mvc.perform(get("/api/me/export.csv?part=mocks").cookie(session)).andExpect(status().isOk())
                .andExpect(content().string(org.hamcrest.Matchers.startsWith(
                        "mock,title,started_at,submitted_at,auto_submitted,late,score,max_score\nsample,")));
    }

    @Test
    void composedMocksAreRebuiltFromTheirId() throws Exception {
        String spec = """
                {"seed":42,"negative":0.25,"minutes":10,"sections":[
                  {"track":"mt","level":"basic","questions":3,"problems":1}]}""";
        MvcResult r = mvc.perform(post("/api/learn/mocks/compose").contentType(MediaType.APPLICATION_JSON)
                .content(spec)).andExpect(status().isOk()).andReturn();
        String slug = json.readTree(r.getResponse().getContentAsString()).get("slug").asString();
        JsonNode first = json.readTree(mvc.perform(get("/api/learn/mocks/" + slug)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        JsonNode again = json.readTree(mvc.perform(get("/api/learn/mocks/" + slug)).andReturn().getResponse()
                .getContentAsString());
        org.assertj.core.api.Assertions.assertThat(first).isEqualTo(again);
        org.assertj.core.api.Assertions.assertThat(first.get("sections").get(0).get("questions").size()).isEqualTo(3);
        org.assertj.core.api.Assertions.assertThat(first.get("timed").asBoolean()).isFalse();
        mvc.perform(post("/api/learn/mocks/compose").contentType(MediaType.APPLICATION_JSON)
                .content(spec.replace("\"questions\":3", "\"questions\":9"))).andExpect(status().isBadRequest());
        mvc.perform(get("/api/learn/mocks/c-garbage!")).andExpect(status().isNotFound());
    }
}
