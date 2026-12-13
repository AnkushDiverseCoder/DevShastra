package dev.devshastra.learn;

import java.sql.Date;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.devshastra.common.ApiExceptions;
import dev.devshastra.learn.TrackDtos.ItemWithLocation;

/**
 * Dashboard numbers for a signed-in learner: activity per day (in the learner's time zone) for the last
 * year, and accuracy by topic over every answer. Streaks, mastery and readiness are worked out in the browser
 * from these and from the learner state (web/src/lib/learn/stats.ts), the same way for guests.
 */
@RestController
@RequestMapping("/api/me")
public class StatsController {

    static final int DAYS = 371; // 53 weeks

    public record Day(LocalDate date, int attempts, int correct, int submissions, int lessons, int checkpoints,
            long seconds) {
    }

    public record TopicStat(String topic, int tries, int right) {
    }

    /** Answered questions with a time, per topic: practice attempts and mock answers together. */
    public record SpeedStat(String topic, int answered, int avgSeconds) {
    }

    public record Stats(String timeZone, List<Day> days, List<TopicStat> topics, List<SpeedStat> speed) {
    }

    private final JdbcClient jdbc;
    private final TrackStore tracks;

    public StatsController(JdbcClient jdbc, TrackStore tracks) {
        this.jdbc = jdbc;
        this.tracks = tracks;
    }

    @GetMapping("/stats")
    Stats stats(@RequestAttribute(LearnerSessionFilter.LEARNER) UUID id, @RequestParam(defaultValue = "UTC") String tz) {
        ZoneId zone;
        try {
            zone = ZoneId.of(tz);
        } catch (DateTimeException ex) {
            throw new ApiExceptions.BadRequest("Unknown time zone.");
        }
        String zoneId = zone.getId();
        LocalDate from = LocalDate.now(zone).minusDays(DAYS - 1);
        Map<LocalDate, long[]> byDay = new TreeMap<>(); // attempts, correct, submissions, lessons, checkpoints, ms
        add(byDay, """
                select (created_at at time zone :tz)::date, count(*), count(*) filter (where correct), 0, 0, 0,
                       coalesce(sum(time_ms), 0)
                from attempt where learner_id = :id and (created_at at time zone :tz)::date >= :from group by 1""",
                id, zoneId, from);
        add(byDay, """
                select (created_at at time zone :tz)::date, 0, 0, count(*), 0, 0, 0
                from submission where learner_id = :id and (created_at at time zone :tz)::date >= :from group by 1""",
                id, zoneId, from);
        add(byDay, """
                select (updated_at at time zone :tz)::date, 0, 0, 0, count(*), 0, 0
                from lesson_progress where learner_id = :id and status = 'completed'
                  and (updated_at at time zone :tz)::date >= :from group by 1""",
                id, zoneId, from);
        add(byDay, """
                select (created_at at time zone :tz)::date, 0, 0, 0, 0, count(*), coalesce(sum(time_ms), 0)
                from checkpoint_result where learner_id = :id and (created_at at time zone :tz)::date >= :from
                group by 1""",
                id, zoneId, from);
        List<Day> days = new ArrayList<>();
        byDay.forEach((d, v) -> days.add(new Day(d, (int) v[0], (int) v[1], (int) v[2], (int) v[3], (int) v[4], v[5] / 1000)));
        return new Stats(zoneId, days, topics(id), speed(id));
    }

    private void add(Map<LocalDate, long[]> byDay, String sql, UUID id, String tz, LocalDate from) {
        jdbc.sql(sql).param("id", id).param("tz", tz).param("from", Date.valueOf(from)).query(rs -> {
            long[] v = byDay.computeIfAbsent(rs.getDate(1).toLocalDate(), k -> new long[6]);
            for (int i = 0; i < 6; i++) {
                v[i] += rs.getLong(i + 2);
            }
        });
    }

    /** Every answer counts, grouped by the item's topic (the same topic the mistake notebook uses). */
    private List<TopicStat> topics(UUID id) {
        Map<String, int[]> perItem = new TreeMap<>();
        jdbc.sql("select item_key, count(*), count(*) filter (where correct) from attempt where learner_id = :id group by 1")
                .param("id", id)
                .query(rs -> {
                    perItem.put(rs.getString(1), new int[] { rs.getInt(2), rs.getInt(3) });
                });
        Map<String, int[]> perTopic = new TreeMap<>();
        for (ItemWithLocation i : tracks.findItems(perItem.keySet())) {
            int[] src = perItem.get(i.item().id());
            int[] t = perTopic.computeIfAbsent(i.item().mistakeTopic(), k -> new int[2]);
            t[0] += src[0];
            t[1] += src[1];
        }
        return perTopic.entrySet().stream().map(e -> new TopicStat(e.getKey(), e.getValue()[0], e.getValue()[1]))
                .sorted(Comparator.comparing(TopicStat::topic)).toList();
    }

    /** Times over 10 minutes are left out: the learner was away, not slow. */
    private List<SpeedStat> speed(UUID id) {
        Map<String, long[]> perItem = new TreeMap<>();
        jdbc.sql("""
                select item_key, count(*), sum(time_ms) from attempt
                where learner_id = :id and time_ms between 1 and 600000 group by 1""")
                .param("id", id)
                .query(rs -> {
                    perItem.put(rs.getString(1), new long[] { rs.getLong(2), rs.getLong(3) });
                });
        Map<String, long[]> perTopic = new TreeMap<>();
        for (ItemWithLocation i : tracks.findItems(perItem.keySet())) {
            if (i.item().itemType() == ItemType.FLASHCARD) {
                continue; // self-graded recall, not a timed answer
            }
            long[] src = perItem.get(i.item().id());
            long[] t = perTopic.computeIfAbsent(i.item().mistakeTopic(), k -> new long[2]);
            t[0] += src[0];
            t[1] += src[1];
        }
        jdbc.sql("""
                select m.topic, count(*), sum(m.time_ms) from mock_answer m join mock_attempt a on a.id = m.attempt_id
                where a.learner_id = :id and m.answered and m.time_ms between 1 and 600000 group by 1""")
                .param("id", id)
                .query(rs -> {
                    long[] t = perTopic.computeIfAbsent(rs.getString(1), k -> new long[2]);
                    t[0] += rs.getLong(2);
                    t[1] += rs.getLong(3);
                });
        return perTopic.entrySet().stream().filter(e -> e.getValue()[0] > 0)
                .map(e -> new SpeedStat(e.getKey(), (int) e.getValue()[0],
                        Math.round(e.getValue()[1] / 1000f / e.getValue()[0])))
                .toList();
    }
}
