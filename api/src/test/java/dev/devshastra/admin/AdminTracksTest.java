package dev.devshastra.admin;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import dev.devshastra.learn.Level;
import dev.devshastra.learn.PracticeItem;
import dev.devshastra.learn.TrackBundle.LevelData;
import dev.devshastra.learn.TrackBundle.SetData;
import dev.devshastra.learn.TrackBundle.TrackData;
import dev.devshastra.learn.TrackStore;
import dev.devshastra.security.TokenIssuer;
import tools.jackson.databind.json.JsonMapper;

/** Admin track views: counts, the review queue, the dry-run validator; all need an admin token. */
@SpringBootTest(properties = {
        "spring.datasource.url=${TEST_DB_URL:jdbc:postgresql://localhost:5432/devshastra_test}",
        "devshastra.content.seed-if-empty=false",
        "devshastra.web.site-url=http://localhost:3000",
        "devshastra.web.internal-url=http://localhost:9",
})
@AutoConfigureMockMvc
class AdminTracksTest {

    @Autowired
    MockMvc mvc;
    @Autowired
    TrackStore tracks;
    @Autowired
    TransactionTemplate tx;
    @Autowired
    JsonMapper json;
    @Autowired
    TokenIssuer tokens;

    private String bearer;

    private PracticeItem mcq(String id, String review) {
        return json.readValue("""
                {"id":"%s","type":"mcq","prompt":"Pick   one\\nplease","options":["a","b"],"answer":0,
                 "explanation":"why","docs":"https://www.postgresql.org/docs/current/","review":"%s","topic":"t"}"""
                .formatted(id, review), PracticeItem.class);
    }

    @BeforeEach
    void setUp() {
        List<LevelData> levels = List.of(
                new LevelData(Level.BASIC, "Basic", "s", List.of(), "", List.of(),
                        List.of(new SetData("set-a", 1, "Set A", "",
                                List.of(mcq("at-1", "verified"), mcq("at-2", "needs-human-review")))),
                        List.of(), null),
                new LevelData(Level.INTERMEDIATE, "Intermediate", "s", List.of(), "", List.of(), List.of(), List.of(), null),
                new LevelData(Level.ADVANCED, "Advanced", "s", List.of(), "", List.of(), List.of(), List.of(), null),
                new LevelData(Level.INTERVIEW, "Interview-ready", "s", List.of(), "", List.of(), List.of(), List.of(), null));
        tx.executeWithoutResult(s -> tracks.replaceAll(
                List.of(new TrackData("at", 1, "Admin track", "", "book", 70, "r", List.of(), levels))));
        bearer = "Bearer " + tokens.issue("admin", "pwd").token();
    }

    @Test
    void needsAnAdminToken() throws Exception {
        mvc.perform(get("/api/admin/tracks")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/admin/content/validate")).andExpect(status().isUnauthorized());
    }

    @Test
    void countsAndListsItemsToReview() throws Exception {
        mvc.perform(get("/api/admin/tracks").header("Authorization", bearer)).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].slug").value("at"))
                .andExpect(jsonPath("$[0].levels[0].level").value("basic"))
                .andExpect(jsonPath("$[0].levels[0].items").value(2))
                .andExpect(jsonPath("$[0].levels[0].itemsToReview").value(1))
                .andExpect(jsonPath("$[0].levels.length()").value(4));
        mvc.perform(get("/api/admin/tracks/at/review").header("Authorization", bearer)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].kind").value("item"))
                .andExpect(jsonPath("$[0].key").value("at-2"))
                .andExpect(jsonPath("$[0].text").value("Pick one please"))
                .andExpect(jsonPath("$[0].href").value("/learn/at/basic/practice/set-a"));
        mvc.perform(get("/api/admin/tracks/at/review?level=intermediate").header("Authorization", bearer))
                .andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/admin/tracks/nope/review").header("Authorization", bearer))
                .andExpect(status().isNotFound());
    }

    @Test
    void validatesTheRealContentFolderWithoutStoringIt() throws Exception {
        mvc.perform(post("/api/admin/content/validate").header("Authorization", bearer)).andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true))
                .andExpect(jsonPath("$.tracks").value(org.hamcrest.Matchers.greaterThan(10)));
        // Nothing was stored: the test track is still the only one.
        mvc.perform(get("/api/admin/tracks").header("Authorization", bearer))
                .andExpect(jsonPath("$.length()").value(1));
    }
}
