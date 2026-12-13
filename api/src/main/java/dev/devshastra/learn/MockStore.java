package dev.devshastra.learn;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** Mock tests, speed targets and learners' mock attempts. */
@Repository
public class MockStore {

    private final JdbcClient jdbc;
    private final JsonMapper json;

    public MockStore(JdbcClient jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    // ---- Content ----

    public void replaceAll(List<Mock.Definition> mocks, List<Mock.SpeedTarget> speed) {
        jdbc.sql("delete from mock_test").update();
        for (Mock.Definition m : mocks) {
            jdbc.sql("""
                    insert into mock_test (slug, position, track_slug, title, summary, minutes, negative, timed, sections)
                    values (:slug, :pos, :track, :title, :summary, :minutes, :negative, :timed, cast(:sections as jsonb))""")
                    .param("slug", m.slug()).param("pos", m.position()).param("track", m.track())
                    .param("title", m.title()).param("summary", m.summary()).param("minutes", m.minutes())
                    .param("negative", m.negative()).param("timed", m.timed())
                    .param("sections", json.writeValueAsString(m.sections())).update();
        }
        jdbc.sql("delete from speed_target").update();
        for (Mock.SpeedTarget s : speed) {
            jdbc.sql("insert into speed_target (topic, label, seconds) values (:t, :l, :s)")
                    .param("t", s.topic()).param("l", s.label()).param("s", s.seconds()).update();
        }
    }

    public List<Mock.Definition> list() {
        return jdbc.sql("""
                select slug, position, track_slug, title, summary, minutes, negative, timed, sections::text
                from mock_test order by position, slug""").query((rs, n) -> new Mock.Definition(rs.getString(1),
                rs.getInt(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getInt(6), rs.getDouble(7),
                rs.getBoolean(8), json.readValue(rs.getString(9), new TypeReference<List<Mock.Section>>() { })))
                .list();
    }

    public Optional<Mock.Definition> find(String slug) {
        return list().stream().filter(m -> m.slug().equals(slug)).findFirst();
    }

    public List<Mock.SpeedTarget> speedTargets() {
        return jdbc.sql("select topic, label, seconds from speed_target order by label")
                .query((rs, n) -> new Mock.SpeedTarget(rs.getString(1), rs.getString(2), rs.getInt(3))).list();
    }

    /** Graded items of one track (and level, when given), in a stable order: the composer's question pool. */
    public List<PracticeItem> itemPool(String track, String level) {
        return jdbc.sql("""
                select payload::text from practice_item
                where track_slug = :track and (:level = '' or level = :level) and item_type <> 'flashcard'
                order by item_key""")
                .param("track", track).param("level", level == null ? "" : level)
                .query((rs, n) -> json.readValue(rs.getString(1), PracticeItem.class)).list();
    }

    /** Problem keys of one track (and level), in a stable order: the composer's problem pool. */
    public List<String> problemPool(String track, String level) {
        return jdbc.sql("""
                select problem_key from track_problem
                where track_slug = :track and (:level = '' or level = :level) order by problem_key""")
                .param("track", track).param("level", level == null ? "" : level).query(String.class).list();
    }

    /** Graded items whose topic (or, without one, first tag) is this topic: the speed drill's pool. */
    public List<PracticeItem> topicPool(String topic) {
        return jdbc.sql("""
                select payload::text from practice_item
                where item_type <> 'flashcard'
                  and coalesce(payload->>'topic', payload->'tags'->>0, 'general') = :topic
                order by item_key""")
                .param("topic", topic)
                .query((rs, n) -> json.readValue(rs.getString(1), PracticeItem.class)).list();
    }

    // ---- Attempts ----

    public record Attempt(long id, UUID learner, String slug, String title, Instant startedAt, Instant submittedAt,
            boolean autoSubmitted, boolean late, String submission, Double score, Double maxScore) {
    }

    public long start(UUID learner, String slug, String title, Instant at) {
        return jdbc.sql("""
                insert into mock_attempt (learner_id, mock_slug, title, started_at) values (:l, :s, :t, :at)
                returning id""")
                .param("l", learner).param("s", slug).param("t", title).param("at", Timestamp.from(at))
                .query(Long.class).single();
    }

    public Optional<Attempt> attempt(UUID learner, long id) {
        return jdbc.sql("""
                select id, learner_id, mock_slug, title, started_at, submitted_at, auto_submitted, late,
                       submission::text, score, max_score
                from mock_attempt where id = :id and learner_id = :l""")
                .param("id", id).param("l", learner).query((rs, n) -> new Attempt(rs.getLong(1),
                        (UUID) rs.getObject(2), rs.getString(3), rs.getString(4), rs.getTimestamp(5).toInstant(),
                        rs.getTimestamp(6) == null ? null : rs.getTimestamp(6).toInstant(), rs.getBoolean(7),
                        rs.getBoolean(8), rs.getString(9), num(rs.getBigDecimal(10)), num(rs.getBigDecimal(11))))
                .optional();
    }

    public List<Attempt> attempts(UUID learner) {
        return jdbc.sql("""
                select id, learner_id, mock_slug, title, started_at, submitted_at, auto_submitted, late, null,
                       score, max_score
                from mock_attempt where learner_id = :l and submitted_at is not null order by submitted_at desc
                limit 100""")
                .param("l", learner).query((rs, n) -> new Attempt(rs.getLong(1), (UUID) rs.getObject(2),
                        rs.getString(3), rs.getString(4), rs.getTimestamp(5).toInstant(),
                        rs.getTimestamp(6).toInstant(), rs.getBoolean(7), rs.getBoolean(8), null,
                        num(rs.getBigDecimal(10)), num(rs.getBigDecimal(11))))
                .list();
    }

    /** Every attempt of a learner with its stored answers, oldest first, for the data export. */
    public List<Attempt> allAttempts(UUID learner) {
        return jdbc.sql("""
                select id, learner_id, mock_slug, title, started_at, submitted_at, auto_submitted, late, submission,
                       score, max_score
                from mock_attempt where learner_id = :l order by started_at""")
                .param("l", learner).query((rs, n) -> new Attempt(rs.getLong(1), (UUID) rs.getObject(2),
                        rs.getString(3), rs.getString(4), rs.getTimestamp(5).toInstant(),
                        rs.getTimestamp(6) == null ? null : rs.getTimestamp(6).toInstant(), rs.getBoolean(7),
                        rs.getBoolean(8), rs.getString(9), num(rs.getBigDecimal(10)), num(rs.getBigDecimal(11))))
                .list();
    }

    public void submit(long id, Mock.Review review, String submission, Instant at) {
        jdbc.sql("""
                update mock_attempt set submitted_at = :at, auto_submitted = :auto, late = :late,
                       submission = cast(:sub as jsonb), score = :score, max_score = :max
                where id = :id""")
                .param("at", Timestamp.from(at)).param("auto", review.autoSubmitted()).param("late", review.late())
                .param("sub", submission).param("score", review.score()).param("max", review.maxScore())
                .param("id", id).update();
        for (Mock.QuestionReview q : review.questions()) {
            jdbc.sql("""
                    insert into mock_answer (attempt_id, item_key, topic, answered, correct, time_ms)
                    values (:a, :k, :t, :ans, :ok, :ms)""")
                    .param("a", id).param("k", q.item().id()).param("t", q.item().mistakeTopic())
                    .param("ans", !"skipped".equals(q.verdict())).param("ok", "right".equals(q.verdict()))
                    .param("ms", q.timeMs()).update();
        }
    }

    private static Double num(java.math.BigDecimal v) {
        return v == null ? null : v.doubleValue();
    }
}
