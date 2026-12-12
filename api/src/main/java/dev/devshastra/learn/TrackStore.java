package dev.devshastra.learn;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import dev.devshastra.common.ApiExceptions;
import dev.devshastra.learn.TrackBundle.CheckpointData;
import dev.devshastra.learn.TrackBundle.LessonData;
import dev.devshastra.learn.TrackBundle.LevelData;
import dev.devshastra.learn.TrackBundle.ProblemData;
import dev.devshastra.learn.TrackBundle.SetData;
import dev.devshastra.learn.TrackBundle.TrackData;
import dev.devshastra.learn.TrackDtos.CheckpointSummary;
import dev.devshastra.learn.TrackDtos.Doc;
import dev.devshastra.learn.TrackDtos.IndexEntry;
import dev.devshastra.learn.TrackDtos.ItemWithLocation;
import dev.devshastra.learn.TrackDtos.LessonDetail;
import dev.devshastra.learn.TrackDtos.LessonSummary;
import dev.devshastra.learn.TrackDtos.LevelDetail;
import dev.devshastra.learn.TrackDtos.LevelSummary;
import dev.devshastra.learn.TrackDtos.MistakesPage;
import dev.devshastra.learn.TrackDtos.PracticeSetDetail;
import dev.devshastra.learn.TrackDtos.ProblemSummary;
import dev.devshastra.learn.TrackDtos.TestInput;
import dev.devshastra.learn.TrackDtos.SetSummary;
import dev.devshastra.learn.TrackDtos.TrackDetail;
import dev.devshastra.learn.TrackDtos.TrackSummary;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** Reads and writes portal content tables with plain SQL. */
@Repository
public class TrackStore {

    private final JdbcClient jdbc;
    private final JsonMapper json;

    public TrackStore(JdbcClient jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    // ---- Write (call inside a transaction) ----

    public void replaceAll(List<TrackData> tracks) {
        jdbc.sql("delete from track").update(); // cascades to levels, lessons, sets and items
        for (TrackData t : tracks) {
            jdbc.sql("""
                    insert into track (slug, position, title, tagline, icon, pass_mark, roadmap_mdx, library_sections)
                    values (:slug, :position, :title, :tagline, :icon, :passMark, :roadmap, :library)""")
                    .param("slug", t.slug()).param("position", t.position()).param("title", t.title())
                    .param("tagline", t.tagline()).param("icon", t.icon()).param("passMark", t.passMark())
                    .param("roadmap", t.roadmapMdx()).param("library", t.librarySections().toArray(String[]::new))
                    .update();
            for (LevelData l : t.levels()) {
                jdbc.sql("""
                        insert into track_level (track_slug, level, position, title, summary, outcomes, mistakes_mdx)
                        values (:track, :level, :position, :title, :summary, :outcomes, :mistakes)""")
                        .param("track", t.slug()).param("level", l.level().id()).param("position", l.level().ordinal())
                        .param("title", l.title()).param("summary", l.summary())
                        .param("outcomes", l.outcomes().toArray(String[]::new)).param("mistakes", l.mistakesMdx())
                        .update();
                for (LessonData lesson : l.lessons()) {
                    jdbc.sql("""
                            insert into track_lesson (track_slug, level, slug, position, title, summary, minutes, review,
                                prerequisites, tags, library_topic, docs, body_mdx)
                            values (:track, :level, :slug, :position, :title, :summary, :minutes, :review,
                                :prerequisites, :tags, :topic, cast(:docs as jsonb), :body)""")
                            .param("track", t.slug()).param("level", l.level().id()).param("slug", lesson.slug())
                            .param("position", lesson.position()).param("title", lesson.title())
                            .param("summary", lesson.summary()).param("minutes", lesson.minutes())
                            .param("review", lesson.review())
                            .param("prerequisites", lesson.prerequisites().toArray(String[]::new))
                            .param("tags", lesson.tags().toArray(String[]::new)).param("topic", lesson.libraryTopic())
                            .param("docs", json.writeValueAsString(lesson.docs())).param("body", lesson.bodyMdx())
                            .update();
                }
                for (SetData s : l.sets()) {
                    jdbc.sql("""
                            insert into practice_set (track_slug, level, slug, position, title, summary)
                            values (:track, :level, :slug, :position, :title, :summary)""")
                            .param("track", t.slug()).param("level", l.level().id()).param("slug", s.slug())
                            .param("position", s.position()).param("title", s.title()).param("summary", s.summary())
                            .update();
                    int position = 0;
                    for (PracticeItem item : s.items()) {
                        jdbc.sql("""
                                insert into practice_item (item_key, track_slug, level, set_slug, position, item_type, payload)
                                values (:key, :track, :level, :set, :position, :type, cast(:payload as jsonb))""")
                                .param("key", item.id()).param("track", t.slug()).param("level", l.level().id())
                                .param("set", s.slug()).param("position", ++position).param("type", item.type())
                                .param("payload", json.writeValueAsString(item)).update();
                    }
                }
                if (l.checkpoint() != null) {
                    CheckpointData cp = l.checkpoint();
                    jdbc.sql("""
                            insert into track_checkpoint (track_slug, level, title, summary, minutes, items)
                            values (:track, :level, :title, :summary, :minutes, cast(:items as jsonb))""")
                            .param("track", t.slug()).param("level", l.level().id()).param("title", cp.title())
                            .param("summary", cp.summary()).param("minutes", cp.minutes())
                            .param("items", json.writeValueAsString(cp.items())).update();
                }
                for (ProblemData pd : l.problems()) {
                    Problem p = pd.problem();
                    jdbc.sql("""
                            insert into track_problem (problem_key, track_slug, level, slug, position, title, difficulty,
                                payload, solutions)
                            values (:key, :track, :level, :slug, :position, :title, :difficulty,
                                cast(:payload as jsonb), cast(:solutions as jsonb))""")
                            .param("key", p.key()).param("track", t.slug()).param("level", l.level().id())
                            .param("slug", p.slug()).param("position", p.position()).param("title", p.title())
                            .param("difficulty", p.difficulty()).param("payload", json.writeValueAsString(p))
                            .param("solutions", json.writeValueAsString(pd.solutions())).update();
                    for (Problem.Test test : pd.tests()) {
                        jdbc.sql("""
                                insert into track_problem_test (problem_key, test_no, input, expected, example)
                                values (:key, :no, :input, :expected, :example)""")
                                .param("key", p.key()).param("no", test.no()).param("input", test.input())
                                .param("expected", test.expected()).param("example", test.example()).update();
                    }
                }
            }
        }
    }

    // ---- Read ----

    public List<TrackSummary> listTracks() {
        record Row(String slug, String title, String tagline, String icon) {
        }
        List<Row> rows = jdbc.sql("select slug, title, tagline, icon from track order by position")
                .query((rs, n) -> new Row(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4))).list();
        Map<String, List<LevelSummary>> levels = new LinkedHashMap<>();
        jdbc.sql("""
                select l.track_slug, l.level, l.title, l.summary,
                       (select count(*) from track_lesson x where x.track_slug = l.track_slug and x.level = l.level),
                       (select count(*) from practice_item i where i.track_slug = l.track_slug and i.level = l.level),
                       (select count(*) from track_problem p where p.track_slug = l.track_slug and p.level = l.level),
                       exists (select 1 from track_checkpoint c where c.track_slug = l.track_slug and c.level = l.level)
                from track_level l order by l.track_slug, l.position""")
                .query((ResultSet rs) -> {
                    String level = rs.getString(2);
                    levels.computeIfAbsent(rs.getString(1), k -> new ArrayList<>()).add(new LevelSummary(level,
                            label(level), rs.getString(3), rs.getString(4), rs.getInt(5), rs.getInt(6), rs.getInt(7),
                            rs.getBoolean(8)));
                });
        return rows.stream().map(r -> {
            List<LevelSummary> ls = levels.getOrDefault(r.slug(), List.of());
            return new TrackSummary(r.slug(), r.title(), r.tagline(), r.icon(),
                    ls.stream().mapToInt(LevelSummary::lessons).sum(), ls.stream().mapToInt(LevelSummary::items).sum(),
                    ls.stream().mapToInt(LevelSummary::problems).sum(), ls);
        }).toList();
    }

    public TrackDetail getTrack(String slug) {
        TrackDetail head = jdbc.sql("""
                select slug, title, tagline, icon, pass_mark, roadmap_mdx, library_sections from track where slug = :slug""")
                .param("slug", slug)
                .query((rs, n) -> new TrackDetail(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4),
                        rs.getInt(5), rs.getString(6), strings(rs.getArray(7)), List.of()))
                .optional().orElseThrow(() -> ApiExceptions.notFound("Track"));
        Map<String, List<LessonSummary>> lessons = new LinkedHashMap<>();
        jdbc.sql("""
                select level, slug, position, title, summary, minutes, review from track_lesson
                where track_slug = :slug order by position, slug""")
                .param("slug", slug)
                .query((ResultSet rs) -> {
                    lessons.computeIfAbsent(rs.getString(1), k -> new ArrayList<>()).add(new LessonSummary(
                            rs.getString(2), slug + "/" + rs.getString(1) + "/" + rs.getString(2), rs.getInt(3),
                            rs.getString(4), rs.getString(5), rs.getInt(6), rs.getString(7)));
                });
        Map<String, List<SetSummary>> sets = new LinkedHashMap<>();
        jdbc.sql("""
                select s.level, s.slug, s.position, s.title, s.summary,
                       (select count(*) from practice_item i where i.track_slug = s.track_slug and i.level = s.level and i.set_slug = s.slug),
                       (select coalesce(array_agg(distinct i.item_type), '{}') from practice_item i
                         where i.track_slug = s.track_slug and i.level = s.level and i.set_slug = s.slug),
                       (select coalesce(array_agg(i.item_key order by i.position), '{}') from practice_item i
                         where i.track_slug = s.track_slug and i.level = s.level and i.set_slug = s.slug)
                from practice_set s where s.track_slug = :slug order by s.position, s.slug""")
                .param("slug", slug)
                .query((ResultSet rs) -> {
                    sets.computeIfAbsent(rs.getString(1), k -> new ArrayList<>()).add(new SetSummary(rs.getString(2),
                            slug + "/" + rs.getString(1) + "/" + rs.getString(2), rs.getInt(3), rs.getString(4),
                            rs.getString(5), rs.getInt(6), strings(rs.getArray(7)), strings(rs.getArray(8))));
                });
        Map<String, List<ProblemSummary>> problems = new LinkedHashMap<>();
        jdbc.sql("""
                select level, slug, position, title, payload->>'summary', difficulty,
                       coalesce(array(select jsonb_array_elements_text(payload->'tags')), '{}')
                from track_problem where track_slug = :slug order by position, slug""")
                .param("slug", slug)
                .query((ResultSet rs) -> {
                    problems.computeIfAbsent(rs.getString(1), k -> new ArrayList<>()).add(new ProblemSummary(
                            rs.getString(2), slug + "/" + rs.getString(1) + "/" + rs.getString(2), rs.getInt(3),
                            rs.getString(4), rs.getString(5), rs.getString(6), strings(rs.getArray(7))));
                });
        Map<String, CheckpointSummary> checkpoints = new HashMap<>();
        jdbc.sql("""
                select level, title, summary, minutes, jsonb_array_length(items) from track_checkpoint
                where track_slug = :slug""")
                .param("slug", slug)
                .query((ResultSet rs) -> {
                    checkpoints.put(rs.getString(1), new CheckpointSummary(rs.getString(2), rs.getString(3),
                            rs.getInt(4), rs.getInt(5)));
                });
        List<LevelDetail> levels = jdbc.sql("""
                select level, title, summary, outcomes, mistakes_mdx <> '' from track_level
                where track_slug = :slug order by position""")
                .param("slug", slug)
                .query((rs, n) -> {
                    String level = rs.getString(1);
                    return new LevelDetail(level, label(level), rs.getString(2), rs.getString(3),
                            strings(rs.getArray(4)), rs.getBoolean(5), lessons.getOrDefault(level, List.of()),
                            sets.getOrDefault(level, List.of()), problems.getOrDefault(level, List.of()),
                            checkpoints.get(level));
                }).list();
        return new TrackDetail(head.slug(), head.title(), head.tagline(), head.icon(), head.passMark(),
                head.roadmapMdx(), head.librarySections(), levels);
    }

    public LessonDetail getLesson(String track, String level, String slug) {
        TrackDetail t = getTrack(track);
        LevelDetail l = t.levels().stream().filter(x -> x.level().equals(level)).findFirst()
                .orElseThrow(() -> ApiExceptions.notFound("Level"));
        List<LessonSummary> all = l.lessons();
        int index = -1;
        for (int i = 0; i < all.size(); i++) {
            if (all.get(i).slug().equals(slug)) {
                index = i;
            }
        }
        if (index < 0) {
            throw ApiExceptions.notFound("Lesson");
        }
        LessonSummary prev = index > 0 ? all.get(index - 1) : null;
        LessonSummary next = index < all.size() - 1 ? all.get(index + 1) : null;
        return jdbc.sql("""
                select title, summary, minutes, review, prerequisites, tags, library_topic, docs::text, body_mdx
                from track_lesson where track_slug = :track and level = :level and slug = :slug""")
                .param("track", track).param("level", level).param("slug", slug)
                .query((rs, n) -> new LessonDetail(track, t.title(), level, label(level), slug,
                        track + "/" + level + "/" + slug, rs.getString(1), rs.getString(2), rs.getInt(3),
                        rs.getString(4), strings(rs.getArray(5)), strings(rs.getArray(6)), rs.getString(7),
                        json.readValue(rs.getString(8), new TypeReference<List<Doc>>() { }), rs.getString(9), prev, next))
                .single();
    }

    public MistakesPage getMistakes(String track, String level) {
        return jdbc.sql("""
                select t.title, l.mistakes_mdx from track_level l join track t on t.slug = l.track_slug
                where l.track_slug = :track and l.level = :level and l.mistakes_mdx <> ''""")
                .param("track", track).param("level", level)
                .query((rs, n) -> new MistakesPage(track, rs.getString(1), level, label(level), rs.getString(2)))
                .optional().orElseThrow(() -> ApiExceptions.notFound("Mistakes page"));
    }

    public PracticeSetDetail getSet(String track, String level, String slug) {
        record Head(String trackTitle, String title, String summary) {
        }
        Head head = jdbc.sql("""
                select t.title, s.title, s.summary from practice_set s join track t on t.slug = s.track_slug
                where s.track_slug = :track and s.level = :level and s.slug = :slug""")
                .param("track", track).param("level", level).param("slug", slug)
                .query((rs, n) -> new Head(rs.getString(1), rs.getString(2), rs.getString(3)))
                .optional().orElseThrow(() -> ApiExceptions.notFound("Practice set"));
        List<PracticeItem> items = jdbc.sql("""
                select payload::text from practice_item where track_slug = :track and level = :level and set_slug = :slug
                order by position""")
                .param("track", track).param("level", level).param("slug", slug)
                .query((rs, n) -> json.readValue(rs.getString(1), PracticeItem.class)).list();
        return new PracticeSetDetail(track, head.trackTitle(), level, label(level), slug,
                track + "/" + level + "/" + slug, head.title(), head.summary(), items);
    }

    public Optional<PracticeItem> findItem(String key) {
        return jdbc.sql("select payload::text from practice_item where item_key = :key").param("key", key)
                .query((rs, n) -> json.readValue(rs.getString(1), PracticeItem.class)).optional();
    }

    /** Track and level of an item, for gating and labels: [track, level]. */
    public Optional<String[]> itemLocation(String key) {
        return jdbc.sql("select track_slug, level from practice_item where item_key = :key").param("key", key)
                .query((rs, n) -> new String[] {rs.getString(1), rs.getString(2)}).optional();
    }

    public List<ItemWithLocation> findItems(Collection<String> keys) {
        if (keys.isEmpty()) {
            return List.of();
        }
        return jdbc.sql("""
                select i.payload::text, i.track_slug, i.level, i.set_slug, s.title
                from practice_item i join practice_set s
                  on s.track_slug = i.track_slug and s.level = i.level and s.slug = i.set_slug
                where i.item_key = any(:keys)""")
                .param("keys", keys.toArray(String[]::new))
                .query((rs, n) -> new ItemWithLocation(json.readValue(rs.getString(1), PracticeItem.class),
                        rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5)))
                .list();
    }

    public void replaceTargets(List<TrackBundle.TargetData> targets) {
        jdbc.sql("delete from learn_target").update();
        for (TrackBundle.TargetData t : targets) {
            List<TargetTrackView> tracks = t.tracks().stream()
                    .map(w -> new TargetTrackView(w.track(), w.upTo().id(), w.weight())).toList();
            jdbc.sql("""
                    insert into learn_target (slug, position, title, summary, tracks)
                    values (:slug, :position, :title, :summary, cast(:tracks as jsonb))""")
                    .param("slug", t.slug()).param("position", t.position()).param("title", t.title())
                    .param("summary", t.summary()).param("tracks", json.writeValueAsString(tracks)).update();
        }
    }

    public record TargetTrackView(String track, String upTo, int weight) {
    }

    public record TargetView(String slug, String title, String summary, List<TargetTrackView> tracks) {
    }

    public List<TargetView> targets() {
        return jdbc.sql("select slug, title, summary, tracks::text from learn_target order by position")
                .query((rs, n) -> new TargetView(rs.getString(1), rs.getString(2), rs.getString(3),
                        List.of(json.readValue(rs.getString(4), TargetTrackView[].class))))
                .list();
    }

    public List<IndexEntry> index() {
        List<IndexEntry> out = new ArrayList<>();
        out.addAll(jdbc.sql("""
                select track_slug, level, slug, title from track_lesson order by track_slug, level, position""")
                .query((rs, n) -> new IndexEntry(rs.getString(1) + "/" + rs.getString(2) + "/" + rs.getString(3),
                        "lesson", rs.getString(1), rs.getString(2), rs.getString(4))).list());
        out.addAll(jdbc.sql("""
                select track_slug, level, slug, title from practice_set order by track_slug, level, position""")
                .query((rs, n) -> new IndexEntry(rs.getString(1) + "/" + rs.getString(2) + "/" + rs.getString(3),
                        "set", rs.getString(1), rs.getString(2), rs.getString(4))).list());
        out.addAll(jdbc.sql("""
                select problem_key, track_slug, level, title from track_problem order by track_slug, level, position""")
                .query((rs, n) -> new IndexEntry(rs.getString(1), "problem", rs.getString(2), rs.getString(3),
                        rs.getString(4))).list());
        return out;
    }

    // ---- Checkpoints ----

    /** A checkpoint with its answers, for grading. Never return the items from an endpoint as they are. */
    public record CheckpointRow(String track, String trackTitle, int passMark, String level, String title,
            String summary, int minutes, List<PracticeItem> items) {
    }

    public Optional<CheckpointRow> checkpoint(String track, String level) {
        return jdbc.sql("""
                select c.track_slug, t.title, t.pass_mark, c.level, c.title, c.summary, c.minutes, c.items::text
                from track_checkpoint c join track t on t.slug = c.track_slug
                where c.track_slug = :track and c.level = :level""")
                .param("track", track).param("level", level)
                .query((rs, n) -> new CheckpointRow(rs.getString(1), rs.getString(2), rs.getInt(3), rs.getString(4),
                        rs.getString(5), rs.getString(6), rs.getInt(7),
                        List.of(json.readValue(rs.getString(8), PracticeItem[].class))))
                .optional();
    }

    /** Levels of a track that have a checkpoint, in study order. */
    public List<Level> checkpointLevels(String track) {
        return jdbc.sql("select level from track_checkpoint where track_slug = :track").param("track", track)
                .query((rs, n) -> Level.parse(rs.getString(1)).orElseThrow()).list().stream().sorted().toList();
    }

    /** Track and level of a lesson key ("track/level/slug"), or empty when there is no such lesson. */
    public Optional<String[]> lessonLocation(String key) {
        String[] p = key.split("/", -1);
        return p.length == 3 && lessonExists(key) ? Optional.of(new String[] {p[0], p[1]}) : Optional.empty();
    }

    // ---- Problems ----

    public Optional<Problem> findProblem(String key) {
        return jdbc.sql("select payload::text from track_problem where problem_key = :key").param("key", key)
                .query((rs, n) -> json.readValue(rs.getString(1), Problem.class)).optional();
    }

    public Problem getProblem(String track, String level, String slug) {
        return findProblem(track + "/" + level + "/" + slug).orElseThrow(() -> ApiExceptions.notFound("Problem"));
    }

    public List<TestInput> testInputs(String key) {
        return jdbc.sql("select test_no, input, example from track_problem_test where problem_key = :key order by test_no")
                .param("key", key).query((rs, n) -> new TestInput(rs.getInt(1), rs.getString(2), rs.getBoolean(3)))
                .list();
    }

    /** Hidden expected outputs, for grading only. Never return these from an endpoint. */
    public List<Problem.Test> testsWithExpected(String key) {
        return jdbc.sql("""
                select test_no, expected, example from track_problem_test where problem_key = :key order by test_no""")
                .param("key", key)
                .query((rs, n) -> new Problem.Test(rs.getInt(1), "", rs.getString(2), rs.getBoolean(3))).list();
    }

    public Map<String, String> solutions(String key) {
        return jdbc.sql("select solutions::text from track_problem where problem_key = :key").param("key", key)
                .query((rs, n) -> json.readValue(rs.getString(1), new TypeReference<Map<String, String>>() { }))
                .optional().orElseThrow(() -> ApiExceptions.notFound("Problem"));
    }

    public boolean problemExists(String key) {
        return jdbc.sql("select count(*) from track_problem where problem_key = :key").param("key", key)
                .query(Integer.class).single() > 0;
    }

    public boolean lessonExists(String key) {
        String[] p = key.split("/", -1);
        if (p.length != 3) {
            return false;
        }
        return jdbc.sql("select count(*) from track_lesson where track_slug = :t and level = :l and slug = :s")
                .param("t", p[0]).param("l", p[1]).param("s", p[2]).query(Integer.class).single() > 0;
    }

    static String label(String level) {
        return Level.parse(level).map(Level::label).orElse(level);
    }

    private static List<String> strings(Array array) throws SQLException {
        if (array == null) {
            return List.of();
        }
        return Arrays.asList((String[]) array.getArray());
    }
}
