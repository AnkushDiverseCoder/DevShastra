package dev.devshastra.learn;

import java.sql.ResultSet;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Learner rows and their learning data, with plain SQL. Every method is scoped to one learner. */
@Repository
public class LearnerStore {

    public record Learner(UUID id, String displayName, Instant createdAt) {
    }

    public record Identity(String provider, Instant createdAt) {
    }

    public record AttemptRow(String itemKey, boolean correct, String answerJson, Integer timeMs, Instant createdAt) {
    }

    public record MistakeRow(String itemKey, String topic, int wrongCount, Instant firstWrongAt, Instant lastWrongAt,
            Instant lastRightAt, String note, Instant resolvedAt) {
    }

    public record NoteRow(String lessonKey, String body, Instant updatedAt) {
    }

    private final JdbcClient jdbc;

    public LearnerStore(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    // ---- Accounts ----

    public Learner create(String displayName, String provider, String subject) {
        UUID id = UUID.randomUUID();
        jdbc.sql("insert into learner (id, display_name) values (:id, :name)").param("id", id)
                .param("name", displayName).update();
        jdbc.sql("insert into learner_identity (provider, subject, learner_id) values (:p, :s, :id)")
                .param("p", provider).param("s", subject).param("id", id).update();
        return find(id).orElseThrow();
    }

    public Optional<Learner> find(UUID id) {
        return jdbc.sql("select id, display_name, created_at from learner where id = :id").param("id", id)
                .query((rs, n) -> new Learner(rs.getObject(1, UUID.class), rs.getString(2),
                        rs.getTimestamp(3).toInstant()))
                .optional();
    }

    public Optional<UUID> findByIdentity(String provider, String subject) {
        return jdbc.sql("select learner_id from learner_identity where provider = :p and subject = :s")
                .param("p", provider).param("s", subject).query(UUID.class).optional();
    }

    public List<Identity> identities(UUID id) {
        return jdbc.sql("select provider, created_at from learner_identity where learner_id = :id order by created_at")
                .param("id", id).query((rs, n) -> new Identity(rs.getString(1), rs.getTimestamp(2).toInstant())).list();
    }

    public List<String> passkeySubjects(UUID id) {
        return jdbc.sql("select subject from learner_identity where learner_id = :id and provider = 'passkey'")
                .param("id", id).query(String.class).list();
    }

    public void rename(UUID id, String displayName) {
        jdbc.sql("update learner set display_name = :name where id = :id").param("id", id).param("name", displayName)
                .update();
    }

    /** Updates last_seen_at at most once an hour, so normal traffic causes no writes. */
    public void touch(UUID id) {
        jdbc.sql("update learner set last_seen_at = now() where id = :id and last_seen_at < now() - interval '1 hour'")
                .param("id", id).update();
    }

    public boolean exists(UUID id) {
        return jdbc.sql("select count(*) from learner where id = :id").param("id", id).query(Integer.class).single() > 0;
    }

    public void delete(UUID id) {
        jdbc.sql("delete from learner where id = :id").param("id", id).update();
    }

    // ---- Lessons ----

    public Map<String, String> progress(UUID id) {
        Map<String, String> out = new LinkedHashMap<>();
        jdbc.sql("select lesson_key, status from lesson_progress where learner_id = :id order by updated_at")
                .param("id", id).query((java.sql.ResultSet rs) -> {
                    out.put(rs.getString(1), rs.getString(2));
                });
        return out;
    }

    public void setProgress(UUID id, String lessonKey, String status) {
        if (status == null) {
            jdbc.sql("delete from lesson_progress where learner_id = :id and lesson_key = :k").param("id", id)
                    .param("k", lessonKey).update();
            return;
        }
        jdbc.sql("""
                insert into lesson_progress (learner_id, lesson_key, status) values (:id, :k, :s)
                on conflict (learner_id, lesson_key) do update set status = excluded.status, updated_at = now()""")
                .param("id", id).param("k", lessonKey).param("s", status).update();
    }

    /** Merge rule: completed wins over in progress; never downgrades. */
    public void mergeProgress(UUID id, String lessonKey, String status) {
        jdbc.sql("""
                insert into lesson_progress (learner_id, lesson_key, status) values (:id, :k, :s)
                on conflict (learner_id, lesson_key) do update
                  set status = case when lesson_progress.status = 'completed' then 'completed' else excluded.status end,
                      updated_at = now()""")
                .param("id", id).param("k", lessonKey).param("s", status).update();
    }

    public List<String> bookmarks(UUID id) {
        return jdbc.sql("select lesson_key from bookmark where learner_id = :id order by created_at desc")
                .param("id", id).query(String.class).list();
    }

    public void setBookmark(UUID id, String lessonKey, boolean on) {
        if (on) {
            jdbc.sql("insert into bookmark (learner_id, lesson_key) values (:id, :k) on conflict do nothing")
                    .param("id", id).param("k", lessonKey).update();
        } else {
            jdbc.sql("delete from bookmark where learner_id = :id and lesson_key = :k").param("id", id)
                    .param("k", lessonKey).update();
        }
    }

    public List<NoteRow> notes(UUID id) {
        return jdbc.sql("select lesson_key, body, updated_at from lesson_note where learner_id = :id order by updated_at desc")
                .param("id", id)
                .query((rs, n) -> new NoteRow(rs.getString(1), rs.getString(2), rs.getTimestamp(3).toInstant())).list();
    }

    public Optional<NoteRow> note(UUID id, String lessonKey) {
        return jdbc.sql("select lesson_key, body, updated_at from lesson_note where learner_id = :id and lesson_key = :k")
                .param("id", id).param("k", lessonKey)
                .query((rs, n) -> new NoteRow(rs.getString(1), rs.getString(2), rs.getTimestamp(3).toInstant()))
                .optional();
    }

    public void setNote(UUID id, String lessonKey, String body) {
        if (body == null || body.isBlank()) {
            jdbc.sql("delete from lesson_note where learner_id = :id and lesson_key = :k").param("id", id)
                    .param("k", lessonKey).update();
            return;
        }
        jdbc.sql("""
                insert into lesson_note (learner_id, lesson_key, body) values (:id, :k, :b)
                on conflict (learner_id, lesson_key) do update set body = excluded.body, updated_at = now()""")
                .param("id", id).param("k", lessonKey).param("b", body).update();
    }

    // ---- Attempts and mistakes ----

    public void recordAttempt(UUID id, String itemKey, boolean correct, String answerJson, Integer timeMs, Instant at,
            String topic) {
        Timestamp when = Timestamp.from(at);
        jdbc.sql("""
                insert into attempt (learner_id, item_key, correct, answer, time_ms, created_at)
                values (:id, :k, :c, cast(:a as jsonb), :t, :at)""")
                .param("id", id).param("k", itemKey).param("c", correct).param("a", answerJson).param("t", timeMs)
                .param("at", when).update();
        if (correct) {
            jdbc.sql("""
                    update mistake set last_right_at = greatest(coalesce(last_right_at, :at), :at)
                    where learner_id = :id and item_key = :k""")
                    .param("id", id).param("k", itemKey).param("at", when).update();
        } else {
            jdbc.sql("""
                    insert into mistake (learner_id, item_key, topic, first_wrong_at, last_wrong_at)
                    values (:id, :k, :topic, :at, :at)
                    on conflict (learner_id, item_key) do update
                      set wrong_count = mistake.wrong_count + 1,
                          last_wrong_at = greatest(mistake.last_wrong_at, excluded.last_wrong_at),
                          topic = excluded.topic,
                          resolved_at = null""")
                    .param("id", id).param("k", itemKey).param("topic", topic).param("at", when).update();
        }
    }

    // ---- Study plan ----

    public Optional<String> plan(UUID id) {
        return jdbc.sql("select plan::text from learner_plan where learner_id = :id").param("id", id).query(String.class).optional();
    }

    public void savePlan(UUID id, String json) {
        jdbc.sql("""
                insert into learner_plan (learner_id, plan) values (:id, cast(:plan as jsonb))
                on conflict (learner_id) do update set plan = excluded.plan, updated_at = now()""")
                .param("id", id).param("plan", json).update();
    }

    public void deletePlan(UUID id) {
        jdbc.sql("delete from learner_plan where learner_id = :id").param("id", id).update();
    }

    // ---- Revision (SM-2) ----

    public record CardRow(String itemKey, double ease, int intervalDays, int reps, Instant dueAt, int lastQuality,
            Instant reviewedAt) {
    }

    /**
     * Updates the item's revision card with this answer's quality. A card is created only when
     * {@code mayCreate} (a flashcard, or a wrong answer); a right answer to an item without a card changes nothing.
     */
    public void review(UUID id, String itemKey, int quality, boolean mayCreate, Instant at) {
        Optional<Srs.Card> old = jdbc.sql("""
                select ease, interval_days, reps, due_at from srs_card where learner_id = :id and item_key = :k""")
                .param("id", id).param("k", itemKey)
                .query((rs, n) -> new Srs.Card(rs.getDouble(1), rs.getInt(2), rs.getInt(3),
                        rs.getTimestamp(4).toInstant()))
                .optional();
        if (old.isEmpty() && !mayCreate) {
            return;
        }
        Srs.Card c = Srs.next(old.orElse(null), quality, at);
        jdbc.sql("""
                insert into srs_card (learner_id, item_key, ease, interval_days, reps, due_at, last_quality, reviewed_at)
                values (:id, :k, :ease, :interval, :reps, :due, :q, :at)
                on conflict (learner_id, item_key) do update
                  set ease = excluded.ease, interval_days = excluded.interval_days, reps = excluded.reps,
                      due_at = excluded.due_at, last_quality = excluded.last_quality, reviewed_at = excluded.reviewed_at""")
                .param("id", id).param("k", itemKey).param("ease", c.ease()).param("interval", c.intervalDays())
                .param("reps", c.reps()).param("due", Timestamp.from(c.dueAt())).param("q", quality)
                .param("at", Timestamp.from(at)).update();
    }

    public List<CardRow> dueCards(UUID id, Instant now, int limit) {
        return jdbc.sql("""
                select item_key, ease, interval_days, reps, due_at, last_quality, reviewed_at from srs_card
                where learner_id = :id and due_at <= :now order by due_at, item_key limit :limit""")
                .param("id", id).param("now", Timestamp.from(now)).param("limit", limit)
                .query((rs, n) -> new CardRow(rs.getString(1), rs.getDouble(2), rs.getInt(3), rs.getInt(4),
                        rs.getTimestamp(5).toInstant(), rs.getInt(6), rs.getTimestamp(7).toInstant()))
                .list();
    }

    /** [due now, all cards] and the next due time after now (null when nothing is waiting). */
    public record RevisionCounts(int due, int total, Instant nextDueAt) {
    }

    public RevisionCounts revisionCounts(UUID id, Instant now) {
        return jdbc.sql("""
                select count(*) filter (where due_at <= :now), count(*), min(due_at) filter (where due_at > :now)
                from srs_card where learner_id = :id""")
                .param("id", id).param("now", Timestamp.from(now))
                .query((rs, n) -> new RevisionCounts(rs.getInt(1), rs.getInt(2),
                        rs.getTimestamp(3) == null ? null : rs.getTimestamp(3).toInstant()))
                .single();
    }

    public List<AttemptRow> attempts(UUID id, int limit) {
        return jdbc.sql("""
                select item_key, correct, answer::text, time_ms, created_at from attempt
                where learner_id = :id order by created_at desc limit :limit""")
                .param("id", id).param("limit", limit)
                .query((rs, n) -> new AttemptRow(rs.getString(1), rs.getBoolean(2), rs.getString(3),
                        (Integer) rs.getObject(4), rs.getTimestamp(5).toInstant()))
                .list();
    }

    /** Per item: number of attempts and whether the latest one was right. */
    public Map<String, int[]> itemStats(UUID id) {
        Map<String, int[]> out = new LinkedHashMap<>();
        jdbc.sql("""
                select item_key, count(*),
                       (array_agg(correct order by created_at desc))[1]::int
                from attempt where learner_id = :id group by item_key""")
                .param("id", id).query((java.sql.ResultSet rs) -> {
                    out.put(rs.getString(1), new int[] {rs.getInt(2), rs.getInt(3)});
                });
        return out;
    }

    public List<MistakeRow> mistakes(UUID id, boolean openOnly) {
        return jdbc.sql("""
                select item_key, topic, wrong_count, first_wrong_at, last_wrong_at, last_right_at, note, resolved_at
                from mistake where learner_id = :id and (:all or resolved_at is null)
                order by last_wrong_at desc""")
                .param("id", id).param("all", !openOnly)
                .query((rs, n) -> new MistakeRow(rs.getString(1), rs.getString(2), rs.getInt(3),
                        rs.getTimestamp(4).toInstant(), rs.getTimestamp(5).toInstant(), instant(rs.getTimestamp(6)),
                        rs.getString(7), instant(rs.getTimestamp(8))))
                .list();
    }

    public boolean updateMistake(UUID id, String itemKey, String note, Boolean resolved) {
        int n = jdbc.sql("""
                update mistake set note = coalesce(cast(:note as text), note),
                       resolved_at = case when cast(:resolved as boolean) is null then resolved_at
                                          when cast(:resolved as boolean) then coalesce(resolved_at, now()) else null end
                where learner_id = :id and item_key = :k""")
                .param("id", id).param("k", itemKey).param("note", note).param("resolved", resolved).update();
        return n > 0;
    }

    public int openMistakeCount(UUID id) {
        return jdbc.sql("select count(*) from mistake where learner_id = :id and resolved_at is null").param("id", id)
                .query(Integer.class).single();
    }

    // ---- Checkpoints ----

    public record CheckpointStat(int best, boolean passed, int tries, Instant lastAt) {
    }

    public void recordCheckpoint(UUID id, String track, String level, Checkpoints.Result r, boolean skipped,
            String answersJson, Integer timeMs, Instant at) {
        jdbc.sql("""
                insert into checkpoint_result (learner_id, track_slug, level, correct, total, score, passed, skipped,
                    answers, time_ms, created_at)
                values (:id, :track, :level, :correct, :total, :score, :passed, :skipped, cast(:answers as jsonb),
                    :time, :at)""")
                .param("id", id).param("track", track).param("level", level).param("correct", r.correct())
                .param("total", r.total()).param("score", r.score()).param("passed", r.passed())
                .param("skipped", skipped).param("answers", answersJson).param("time", timeMs)
                .param("at", Timestamp.from(at)).update();
    }

    /** Best score per "track/level" checkpoint. */
    public Map<String, CheckpointStat> checkpointStats(UUID id) {
        Map<String, CheckpointStat> out = new LinkedHashMap<>();
        jdbc.sql("""
                select track_slug || '/' || level, max(score), bool_or(passed), count(*), max(created_at)
                from checkpoint_result where learner_id = :id group by track_slug, level""")
                .param("id", id)
                .query((ResultSet rs) -> {
                    out.put(rs.getString(1), new CheckpointStat(rs.getInt(2), rs.getBoolean(3), rs.getInt(4),
                            rs.getTimestamp(5).toInstant()));
                });
        return out;
    }

    /** Levels of a track whose checkpoint this learner has passed. */
    public List<Level> passedLevels(UUID id, String track) {
        return jdbc.sql("""
                select distinct level from checkpoint_result where learner_id = :id and track_slug = :track and passed""")
                .param("id", id).param("track", track)
                .query((rs, n) -> Level.parse(rs.getString(1)).orElse(null)).list().stream()
                .filter(java.util.Objects::nonNull).toList();
    }

    // ---- Problems ----

    public record ProblemStat(int submissions, boolean solved, String lastVerdict, int hints) {
    }

    public record SubmissionRow(String problemKey, String lang, String verdict, int passed, int total, Integer timeMs,
            Instant createdAt) {
    }

    public void recordSubmission(UUID id, String problemKey, String lang, ProblemGrading.Result r, String code,
            Instant at) {
        jdbc.sql("""
                insert into submission (learner_id, problem_key, lang, verdict, passed, total, time_ms, code, created_at)
                values (:id, :k, :lang, :verdict, :passed, :total, :time, :code, :at)""")
                .param("id", id).param("k", problemKey).param("lang", lang).param("verdict", r.verdict())
                .param("passed", r.passed()).param("total", r.total()).param("time", r.timeMs()).param("code", code)
                .param("at", Timestamp.from(at)).update();
    }

    public void useHint(UUID id, String problemKey, int hintNo) {
        jdbc.sql("""
                insert into hint_use (learner_id, problem_key, hint_no) values (:id, :k, :n)
                on conflict do nothing""")
                .param("id", id).param("k", problemKey).param("n", hintNo).update();
    }

    /** Per problem: submissions, whether any was accepted, the latest verdict and the hints opened. */
    public Map<String, ProblemStat> problemStats(UUID id) {
        Map<String, ProblemStat> out = new LinkedHashMap<>();
        jdbc.sql("""
                select k, coalesce(s.n, 0), coalesce(s.solved, false), s.last, coalesce(h.n, 0)
                from (select problem_key k from submission where learner_id = :id
                      union select problem_key from hint_use where learner_id = :id) keys
                left join (select problem_key, count(*) n, bool_or(verdict = 'accepted') solved,
                                  (array_agg(verdict order by created_at desc, id desc))[1] last
                           from submission where learner_id = :id group by problem_key) s on s.problem_key = k
                left join (select problem_key, max(hint_no) n from hint_use where learner_id = :id
                           group by problem_key) h on h.problem_key = k""")
                .param("id", id).query((java.sql.ResultSet rs) -> {
                    out.put(rs.getString(1), new ProblemStat(rs.getInt(2), rs.getBoolean(3), rs.getString(4),
                            rs.getInt(5)));
                });
        return out;
    }

    public List<SubmissionRow> submissions(UUID id, int limit) {
        return jdbc.sql("""
                select problem_key, lang, verdict, passed, total, time_ms, created_at from submission
                where learner_id = :id order by created_at desc, id desc limit :limit""")
                .param("id", id).param("limit", limit)
                .query((rs, n) -> new SubmissionRow(rs.getString(1), rs.getString(2), rs.getString(3), rs.getInt(4),
                        rs.getInt(5), (Integer) rs.getObject(6), rs.getTimestamp(7).toInstant()))
                .list();
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }
}
