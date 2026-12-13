package dev.devshastra.admin;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.devshastra.common.ApiExceptions;
import dev.devshastra.config.DevShastraProperties;
import dev.devshastra.content.ContentBundle;
import dev.devshastra.content.ContentLoader;
import dev.devshastra.content.ContentValidationException;
import dev.devshastra.learn.TrackSync;

/**
 * Admin views of the portal tracks: counts per level, the queue of items still marked
 * needs-human-review, a dry-run validation of the content folder, and a reload of the tracks.
 * Tracks are edited in git, not here.
 */
@RestController
@RequestMapping("/api/admin")
public class AdminTracksController {

    static final String NEEDS_REVIEW = "needs-human-review";

    public record LevelSummary(String level, String title, int lessons, int lessonsToReview, int items,
            int itemsToReview, int problems, int problemsToReview, int checkpointItems, int checkpointToReview) {
    }

    public record TrackSummary(String slug, String title, List<LevelSummary> levels) {
    }

    /** kind: lesson, item, checkpoint or problem. href: the public page that shows it. */
    public record ReviewEntry(String kind, String level, String key, String text, String docs, String href) {
    }

    public record ValidationReport(boolean ok, List<String> errors, int sections, int topics, int questions,
            int tracks, int practiceItems, int problems, int checkpoints) {
    }

    private final JdbcClient jdbc;
    private final ContentLoader loader;
    private final TrackSync trackSync;
    private final Path contentDir;

    public AdminTracksController(JdbcClient jdbc, ContentLoader loader, TrackSync trackSync,
            DevShastraProperties props) {
        this.jdbc = jdbc;
        this.loader = loader;
        this.trackSync = trackSync;
        this.contentDir = Path.of(props.content().dir());
    }

    @GetMapping("/tracks")
    List<TrackSummary> tracks() {
        Map<String, TrackSummary> out = new LinkedHashMap<>();
        Map<String, List<LevelSummary>> levels = new LinkedHashMap<>();
        jdbc.sql("select slug, title from track order by position").query((rs, n) -> {
            List<LevelSummary> list = new ArrayList<>();
            levels.put(rs.getString(1), list);
            out.put(rs.getString(1), new TrackSummary(rs.getString(1), rs.getString(2), list));
            return null;
        }).list();
        jdbc.sql("""
                select l.track_slug, l.level, l.title,
                  (select count(*) from track_lesson x where x.track_slug = l.track_slug and x.level = l.level),
                  (select count(*) from track_lesson x where x.track_slug = l.track_slug and x.level = l.level
                     and x.review = :nr),
                  (select count(*) from practice_item x where x.track_slug = l.track_slug and x.level = l.level),
                  (select count(*) from practice_item x where x.track_slug = l.track_slug and x.level = l.level
                     and x.payload->>'review' = :nr),
                  (select count(*) from track_problem x where x.track_slug = l.track_slug and x.level = l.level),
                  (select count(*) from track_problem x where x.track_slug = l.track_slug and x.level = l.level
                     and x.payload->>'review' = :nr),
                  coalesce((select jsonb_array_length(c.items) from track_checkpoint c
                     where c.track_slug = l.track_slug and c.level = l.level), 0),
                  coalesce((select count(*) from track_checkpoint c, jsonb_array_elements(c.items) i
                     where c.track_slug = l.track_slug and c.level = l.level and i->>'review' = :nr), 0)
                from track_level l order by l.track_slug, l.position""")
                .param("nr", NEEDS_REVIEW)
                .query((rs, n) -> {
                    List<LevelSummary> list = levels.get(rs.getString(1));
                    if (list != null) {
                        list.add(new LevelSummary(rs.getString(2), rs.getString(3), rs.getInt(4), rs.getInt(5),
                                rs.getInt(6), rs.getInt(7), rs.getInt(8), rs.getInt(9), rs.getInt(10), rs.getInt(11)));
                    }
                    return null;
                }).list();
        return List.copyOf(out.values());
    }

    /** Everything in one track still marked needs-human-review, in reading order. */
    @GetMapping("/tracks/{slug}/review")
    List<ReviewEntry> review(@PathVariable String slug, @RequestParam(defaultValue = "") String level) {
        if (jdbc.sql("select count(*) from track where slug = :s").param("s", slug).query(Integer.class).single() == 0) {
            throw ApiExceptions.notFound("Track");
        }
        String lv = level.isBlank() ? null : level;
        String base = "/learn/" + slug + "/";
        List<ReviewEntry> out = new ArrayList<>();
        jdbc.sql("""
                select x.level, x.slug, x.title, coalesce(x.docs->0->>'url', '') from track_lesson x
                join track_level l on l.track_slug = x.track_slug and l.level = x.level
                where x.track_slug = :t and x.review = :nr and (cast(:lv as text) is null or x.level = :lv)
                order by l.position, x.position""")
                .param("t", slug).param("nr", NEEDS_REVIEW).param("lv", lv)
                .query((rs, n) -> out.add(new ReviewEntry("lesson", rs.getString(1), rs.getString(2), rs.getString(3),
                        rs.getString(4), base + rs.getString(1) + "/" + rs.getString(2))))
                .list();
        jdbc.sql("""
                select x.level, x.item_key, x.payload->>'prompt', coalesce(x.payload->>'docs', ''), x.set_slug
                from practice_item x
                join track_level l on l.track_slug = x.track_slug and l.level = x.level
                join practice_set s on s.track_slug = x.track_slug and s.level = x.level and s.slug = x.set_slug
                where x.track_slug = :t and x.payload->>'review' = :nr and (cast(:lv as text) is null or x.level = :lv)
                order by l.position, s.position, x.position""")
                .param("t", slug).param("nr", NEEDS_REVIEW).param("lv", lv)
                .query((rs, n) -> out.add(new ReviewEntry("item", rs.getString(1), rs.getString(2),
                        excerpt(rs.getString(3)), rs.getString(4),
                        base + rs.getString(1) + "/practice/" + rs.getString(5))))
                .list();
        jdbc.sql("""
                select c.level, i->>'id', i->>'prompt', coalesce(i->>'docs', '') from track_checkpoint c
                join track_level l on l.track_slug = c.track_slug and l.level = c.level,
                jsonb_array_elements(c.items) with ordinality as e(i, pos)
                where c.track_slug = :t and i->>'review' = :nr and (cast(:lv as text) is null or c.level = :lv)
                order by l.position, pos""")
                .param("t", slug).param("nr", NEEDS_REVIEW).param("lv", lv)
                .query((rs, n) -> out.add(new ReviewEntry("checkpoint", rs.getString(1), rs.getString(2),
                        excerpt(rs.getString(3)), rs.getString(4), base + rs.getString(1) + "/checkpoint")))
                .list();
        jdbc.sql("""
                select x.level, x.slug, x.title, coalesce(x.payload->'docs'->0->>'url', x.payload->>'docs', '')
                from track_problem x
                join track_level l on l.track_slug = x.track_slug and l.level = x.level
                where x.track_slug = :t and x.payload->>'review' = :nr and (cast(:lv as text) is null or x.level = :lv)
                order by l.position, x.position""")
                .param("t", slug).param("nr", NEEDS_REVIEW).param("lv", lv)
                .query((rs, n) -> out.add(new ReviewEntry("problem", rs.getString(1), rs.getString(2),
                        rs.getString(3), rs.getString(4), base + rs.getString(1) + "/problems/" + rs.getString(2))))
                .list();
        return out;
    }

    /** Loads the whole content folder with the real loaders and reports problems. Stores nothing. */
    @PostMapping("/content/validate")
    ValidationReport validate() {
        try {
            ContentBundle b = loader.load(contentDir);
            int checkpoints = (int) b.tracks().stream().flatMap(t -> t.levels().stream())
                    .filter(l -> l.checkpoint() != null).count();
            return new ValidationReport(true, List.of(), b.sections().size(), b.topicCount(), b.questionCount(),
                    b.tracks().size(), b.practiceItemCount(), b.problemCount(), checkpoints);
        } catch (ContentValidationException e) {
            return new ValidationReport(false, e.errors(), 0, 0, 0, 0, 0, 0, 0);
        }
    }

    /** Reloads tracks, targets, mocks and speed targets from the folder (as on every start). */
    @PostMapping("/tracks/sync")
    TrackSync.Result syncTracks() {
        return trackSync.syncWithReport();
    }

    static String excerpt(String s) {
        if (s == null) {
            return "";
        }
        String one = s.replaceAll("\\s+", " ").strip();
        return one.length() <= 160 ? one : one.substring(0, 157) + "…";
    }
}
