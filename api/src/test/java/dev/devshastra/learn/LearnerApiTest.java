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
import dev.devshastra.learn.TrackBundle.ProblemData;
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
        Problem doubler = new Problem("t/basic/doubler", "t", "basic", "doubler", 1, "Doubler", "s", "easy",
                "verified", List.of(), "Print 2n.", "n", "2n", List.of(), List.of(new Problem.Example(1, "2\n", "4", "")),
                List.of("h1", "h2", "h3"), "a", new Problem.Complexity("O(1)", "O(1)"), 2000,
                List.of(new TrackDtos.Doc("d", "https://docs.python.org/3/")), 3, Problem.CODE,
                Problem.LANGUAGES.get(Problem.CODE), null, null, null);
        ProblemData problem = new ProblemData(doubler, List.of(new Problem.Test(1, "2\n", "4", true),
                new Problem.Test(2, "5\n", "10", false), new Problem.Test(3, "0\n", "0", false)),
                java.util.Map.of("python", "print(2 * int(input()))"));
        java.util.function.Function<String, PracticeItem> pick0 = itemId -> json.readValue("""
                {"id":"%s","type":"mcq","prompt":"Pick a","options":["a","b"],"answer":0,"explanation":"x",
                 "docs":"https://www.postgresql.org/docs/current/","review":"verified","topic":"%s"}"""
                .formatted(itemId, itemId.startsWith("cp-1") ? "joins" : "nulls"), PracticeItem.class);
        TrackBundle.CheckpointData checkpoint = new TrackBundle.CheckpointData("Basic checkpoint", "", 10,
                List.of(pick0.apply("cp-1"), pick0.apply("cp-2"), pick0.apply("cp-3"), pick0.apply("cp-4"),
                        pick0.apply("cp-5")));
        List<LevelData> levels = List.of(
                new LevelData(Level.BASIC, "Basic", "s", List.of(), "", List.of(lesson),
                        List.of(new SetData("warm-up", 1, "Warm-up", "", List.of(mcq, blank))), List.of(problem), checkpoint),
                new LevelData(Level.INTERMEDIATE, "Intermediate", "s", List.of(), "", List.of(),
                        List.of(new SetData("deeper", 1, "Deeper", "", List.of(pick0.apply("t-int")))), List.of(), null),
                new LevelData(Level.ADVANCED, "Advanced", "s", List.of(), "", List.of(), List.of(), List.of(), null),
                new LevelData(Level.INTERVIEW, "Interview-ready", "s", List.of(), "", List.of(), List.of(), List.of(), null));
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
    void checkpointsGradeOnTheServerAndOpenTheNextLevel() throws Exception {
        // The public view has the questions but no answers.
        mvc.perform(get("/api/tracks/t/basic/checkpoint")).andExpect(status().isOk())
                .andExpect(jsonPath("$.questions.length()").value(5))
                .andExpect(jsonPath("$.passMark").value(70))
                .andExpect(jsonPath("$.questions[0].answer").doesNotExist())
                .andExpect(jsonPath("$.questions[0].explanation").doesNotExist());
        mvc.perform(get("/api/tracks/t")).andExpect(jsonPath("$.levels[0].checkpoint.questions").value(5))
                .andExpect(jsonPath("$.levels[1].checkpoint").doesNotExist());

        // Intermediate is locked for a signed-in learner until the Basic checkpoint is passed.
        String intAttempt = "{\"itemKey\":\"t-int\",\"answer\":{\"choice\":0}}";
        mvc.perform(signedIn(post("/api/me/attempts")).content(intAttempt)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.detail").value("This level is locked. Pass the Basic checkpoint to open it."));

        // 3 of 5 (60%) fails; a missing answer counts as wrong.
        String three = "{\"track\":\"t\",\"level\":\"basic\",\"answers\":{\"cp-1\":{\"choice\":1},"
                + "\"cp-2\":{\"choice\":0},\"cp-3\":{\"choice\":0},\"cp-4\":{\"choice\":0}},\"timeMs\":60000}";
        mvc.perform(signedIn(post("/api/me/checkpoints")).content(three)).andExpect(status().isOk())
                .andExpect(jsonPath("$.result.score").value(60)).andExpect(jsonPath("$.result.passed").value(false))
                .andExpect(jsonPath("$.result.topics[0].topic").value("joins"))
                .andExpect(jsonPath("$.result.topics[0].correct").value(0))
                .andExpect(jsonPath("$.skipped").value(false));
        mvc.perform(signedIn(post("/api/me/attempts")).content(intAttempt)).andExpect(status().isForbidden());

        String all = "{\"track\":\"t\",\"level\":\"basic\",\"answers\":{\"cp-1\":{\"choice\":0},"
                + "\"cp-2\":{\"choice\":0},\"cp-3\":{\"choice\":0},\"cp-4\":{\"choice\":0},\"cp-5\":{\"choice\":0}}}";
        mvc.perform(signedIn(post("/api/me/checkpoints")).content(all))
                .andExpect(jsonPath("$.result.score").value(100)).andExpect(jsonPath("$.result.passed").value(true));
        mvc.perform(signedIn(post("/api/me/attempts")).content(intAttempt)).andExpect(status().isOk());
        mvc.perform(get("/api/me").cookie(session)).andExpect(jsonPath("$.checkpoints['t/basic'].best").value(100))
                .andExpect(jsonPath("$.checkpoints['t/basic'].passed").value(true))
                .andExpect(jsonPath("$.checkpoints['t/basic'].tries").value(2));

        // Guests are graded but nothing is stored, and they are never gated.
        mvc.perform(post("/api/tracks/t/basic/checkpoint/grade").contentType(MediaType.APPLICATION_JSON)
                .content(all)).andExpect(status().isOk()).andExpect(jsonPath("$.passed").value(true));
        mvc.perform(post("/api/tracks/t/basic/checkpoint/grade").contentType(MediaType.APPLICATION_JSON)
                .content("{\"answers\":{\"cp-1\":{\"choice\":\"x\"}}}")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/tracks/t/intermediate/checkpoint")).andExpect(status().isNotFound());
    }

    @Test
    void guestCheckpointsMergeAndCountAsTestingOut() throws Exception {
        String body = "{\"checkpoints\":[{\"track\":\"t\",\"level\":\"basic\",\"at\":\"2026-12-11T10:00:00Z\","
                + "\"answers\":{\"cp-1\":{\"choice\":0},\"cp-2\":{\"choice\":0},\"cp-3\":{\"choice\":0},"
                + "\"cp-4\":{\"choice\":0},\"cp-5\":{\"choice\":0}}},"
                + "{\"track\":\"t\",\"level\":\"advanced\",\"at\":\"2026-12-11T10:00:00Z\",\"answers\":{}}]}";
        mvc.perform(signedIn(post("/api/me/merge")).content(body)).andExpect(status().isOk())
                .andExpect(jsonPath("$.checkpoints").value(1)).andExpect(jsonPath("$.skipped").value(1));
        mvc.perform(signedIn(post("/api/me/attempts")).content("{\"itemKey\":\"t-int\",\"answer\":{\"choice\":0}}"))
                .andExpect(status().isOk());
    }

    @Test
    void statsCountActivityPerDayAndAccuracyByTopic() throws Exception {
        mvc.perform(signedIn(post("/api/me/attempts")).content("{\"itemKey\":\"t-mcq\",\"answer\":{\"choice\":0},\"timeMs\":4000}"));
        mvc.perform(signedIn(post("/api/me/attempts")).content("{\"itemKey\":\"t-mcq\",\"answer\":{\"choice\":1},\"timeMs\":2000}"));
        // 23:30 UTC yesterday and 00:30 UTC today: two days in UTC, one day (05:00 and 06:00) in Kolkata (UTC+5:30).
        String midnight = "(date_trunc('day', now() at time zone 'UTC') at time zone 'UTC')";
        jdbc.sql("update attempt set created_at = " + midnight + " - interval '30 minutes' where learner_id = :id and time_ms = 2000")
                .param("id", learnerId).update();
        jdbc.sql("update attempt set created_at = " + midnight + " + interval '30 minutes' where learner_id = :id and time_ms = 4000")
                .param("id", learnerId).update();
        mvc.perform(get("/api/me/stats?tz=UTC").cookie(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.days.length()").value(2))
                .andExpect(jsonPath("$.topics[0].tries").value(2)).andExpect(jsonPath("$.topics[0].right").value(1));
        mvc.perform(get("/api/me/stats?tz=Asia/Kolkata").cookie(session))
                .andExpect(jsonPath("$.timeZone").value("Asia/Kolkata"))
                .andExpect(jsonPath("$.days.length()").value(1))
                .andExpect(jsonPath("$.days[0].attempts").value(2)).andExpect(jsonPath("$.days[0].seconds").value(6));
        mvc.perform(get("/api/me/stats?tz=Mars/Base").cookie(session)).andExpect(status().isBadRequest());
    }

    @Test
    void studyPlansAreStoredAsGiven() throws Exception {
        mvc.perform(get("/api/me/plan").cookie(session)).andExpect(status().isNoContent());
        String plan = "{\"version\":1,\"createdAt\":\"2026-12-12T10:00:00Z\",\"settings\":{\"tracks\":[\"test\"],\"minutesPerDay\":60,"
                + "\"studyDays\":[1,2,3],\"start\":\"2026-12-14\",\"target\":\"2026-12-20\"},\"days\":[{\"date\":\"2026-12-14\","
                + "\"revision\":15,\"tasks\":[]}],\"leftover\":[]}";
        mvc.perform(signedIn(put("/api/me/plan")).content(plan)).andExpect(status().isNoContent());
        mvc.perform(get("/api/me/plan").cookie(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.settings.minutesPerDay").value(60)).andExpect(jsonPath("$.days[0].date").value("2026-12-14"));
        mvc.perform(signedIn(put("/api/me/plan")).content("{\"version\":2}")).andExpect(status().isBadRequest());
        mvc.perform(signedIn(put("/api/me/plan")).content("{\"version\":1,\"settings\":{},\"leftover\":[],\"days\":["
                + "{},".repeat(400) + "{}]}")).andExpect(status().isBadRequest());
        mvc.perform(signedIn(delete("/api/me/plan"))).andExpect(status().isNoContent());
        mvc.perform(get("/api/me/plan").cookie(session)).andExpect(status().isNoContent());
    }

    @Test
    void failedItemsAndFlashcardsReturnInRevision() throws Exception {
        // A right first answer makes no card; a wrong one does, due a day later.
        mvc.perform(signedIn(post("/api/me/attempts")).content("{\"itemKey\":\"t-blank\",\"answer\":{\"blanks\":[\"HAVING\"]}}"))
                .andExpect(jsonPath("$.correct").value(true));
        mvc.perform(signedIn(post("/api/me/attempts")).content("{\"itemKey\":\"t-mcq\",\"answer\":{\"choice\":0}}"))
                .andExpect(jsonPath("$.correct").value(false));
        mvc.perform(get("/api/me/revision").cookie(session)).andExpect(jsonPath("$.due").value(0))
                .andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.nextDueAt").exists());

        // A day later it is due, with its item.
        jdbc.sql("update srs_card set due_at = now() - interval '1 minute' where learner_id = :id").param("id", learnerId).update();
        mvc.perform(get("/api/me/revision").cookie(session)).andExpect(jsonPath("$.due").value(1))
                .andExpect(jsonPath("$.cards[0].itemKey").value("t-mcq"))
                .andExpect(jsonPath("$.cards[0].item.setTitle").value("Warm-up"));
        mvc.perform(get("/api/me").cookie(session)).andExpect(jsonPath("$.revisionDue").value(1));

        // Answering it right moves it on (reps 1, 1 day); wrong again resets it.
        mvc.perform(signedIn(post("/api/me/attempts")).content("{\"itemKey\":\"t-mcq\",\"answer\":{\"choice\":1}}"));
        Integer interval = jdbc.sql("select interval_days from srs_card where learner_id = :id and item_key = 't-mcq'")
                .param("id", learnerId).query(Integer.class).single();
        org.assertj.core.api.Assertions.assertThat(interval).isEqualTo(1);
        mvc.perform(get("/api/me/revision").cookie(session)).andExpect(jsonPath("$.due").value(0));

        // A grade must agree with "knew" and is for flashcards only.
        mvc.perform(signedIn(post("/api/me/attempts")).content("{\"itemKey\":\"t-mcq\",\"answer\":{\"choice\":1},\"grade\":5}"))
                .andExpect(status().isBadRequest());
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

    private static final String ALL_RIGHT = """
            [{"test":1,"status":"ok","stdout":"4\\n","timeMs":3},{"test":2,"status":"ok","stdout":"10","timeMs":5},
             {"test":3,"status":"ok","stdout":"0  \\n\\n","timeMs":2}]""";

    @Test
    void problemsKeepExpectedOutputsOnTheServer() throws Exception {
        mvc.perform(get("/api/tracks/t/basic/problems/doubler")).andExpect(status().isOk())
                .andExpect(jsonPath("$.tests").value(3)).andExpect(jsonPath("$.examples[0].output").value("4"))
                .andExpect(jsonPath("$.solutions").doesNotExist());
        String tests = mvc.perform(get("/api/tracks/t/basic/problems/doubler/tests")).andExpect(status().isOk())
                .andExpect(jsonPath("$[1].input").value("5\n")).andExpect(jsonPath("$[0].example").value(true))
                .andReturn().getResponse().getContentAsString();
        assertThat(tests).doesNotContain("expected").doesNotContain("\"10\"");
        mvc.perform(get("/api/tracks/t").accept(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.levels[0].problems[0].key").value("t/basic/doubler"));

        // A guest check: graded, not stored. Trailing spaces and blank lines do not matter.
        mvc.perform(post("/api/tracks/t/basic/problems/doubler/check").contentType(MediaType.APPLICATION_JSON)
                .content("{\"results\":" + ALL_RIGHT + "}"))
                .andExpect(jsonPath("$.verdict").value("accepted")).andExpect(jsonPath("$.passed").value(3))
                .andExpect(jsonPath("$.timeMs").value(5));
        mvc.perform(post("/api/tracks/t/basic/problems/doubler/check").contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"results":[{"test":1,"status":"ok","stdout":"4"},{"test":2,"status":"ok","stdout":"11"},
                         {"test":3,"status":"time_limit","stdout":""}]}"""))
                .andExpect(jsonPath("$.verdict").value("wrong_answer")).andExpect(jsonPath("$.passed").value(1))
                .andExpect(jsonPath("$.tests[2].verdict").value("time_limit"));
        mvc.perform(post("/api/tracks/t/basic/problems/doubler/check").contentType(MediaType.APPLICATION_JSON)
                .content("{\"results\":[{\"test\":1,\"status\":\"hacked\"}]}")).andExpect(status().isBadRequest());
        assertThat(mvc.perform(get("/api/tracks/t/basic/problems/doubler/solutions")).andReturn().getResponse()
                .getContentAsString()).contains("print(2 * int(input()))");
    }

    @Test
    void signedInSubmissionsAndHintsAreRecordedAndMerged() throws Exception {
        mvc.perform(signedIn(post("/api/me/submissions")).content("""
                {"problemKey":"t/basic/doubler","lang":"python","code":"print(0)",
                 "results":[{"test":1,"status":"ok","stdout":"0"}]}"""))
                .andExpect(jsonPath("$.verdict").value("wrong_answer")).andExpect(jsonPath("$.tests[1].verdict").value("not_run"));
        mvc.perform(signedIn(post("/api/me/submissions")).content(
                "{\"problemKey\":\"t/basic/doubler\",\"lang\":\"python\",\"code\":\"print(2*int(input()))\",\"results\":"
                        + ALL_RIGHT + "}"))
                .andExpect(jsonPath("$.verdict").value("accepted"));
        mvc.perform(signedIn(post("/api/me/submissions")).content(
                "{\"problemKey\":\"t/basic/doubler\",\"lang\":\"cobol\",\"code\":\"x\",\"results\":[]}"))
                .andExpect(status().isBadRequest());
        mvc.perform(signedIn(post("/api/me/hints")).content("{\"problemKey\":\"t/basic/doubler\",\"hint\":2}"))
                .andExpect(status().isNoContent());
        mvc.perform(signedIn(post("/api/me/hints")).content("{\"problemKey\":\"t/basic/doubler\",\"hint\":4}"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/me").cookie(session))
                .andExpect(jsonPath("$.problems['t/basic/doubler'].submissions").value(2))
                .andExpect(jsonPath("$.problems['t/basic/doubler'].solved").value(true))
                .andExpect(jsonPath("$.problems['t/basic/doubler'].lastVerdict").value("accepted"))
                .andExpect(jsonPath("$.problems['t/basic/doubler'].hints").value(2));

        // Guest submissions are graded again on merge; a forged "accepted" means nothing.
        jdbc.sql("delete from submission").update();
        jdbc.sql("delete from hint_use").update();
        mvc.perform(signedIn(post("/api/me/merge")).content("""
                {"submissions":[{"problemKey":"t/basic/doubler","lang":"javascript","code":"x","verdict":"accepted",
                  "results":[{"test":1,"status":"ok","stdout":"5"}],"at":"2026-12-10T10:00:00Z"},
                  {"problemKey":"t/basic/missing","lang":"python","code":"x","results":[],"at":"2026-12-10T10:00:00Z"}],
                 "hints":{"t/basic/doubler":3}}"""))
                .andExpect(jsonPath("$.submissions").value(1)).andExpect(jsonPath("$.skipped").value(1));
        mvc.perform(get("/api/me").cookie(session))
                .andExpect(jsonPath("$.problems['t/basic/doubler'].solved").value(false))
                .andExpect(jsonPath("$.problems['t/basic/doubler'].hints").value(3));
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
