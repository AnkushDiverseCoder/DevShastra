package dev.devshastra.admin;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.devshastra.config.DevShastraProperties;
import dev.devshastra.content.ContentBundle;
import dev.devshastra.content.ContentLoader;
import dev.devshastra.content.ContentValidationException;
import dev.devshastra.learn.TrackSync;

/**
 * Admin views of the portal tracks: counts per level, a dry-run validation of the content folder,
 * and a reload of the tracks.
 * Tracks are edited in git, not here.
 */
@RestController
@RequestMapping("/api/admin")
public class AdminTracksController {

    public record LevelSummary(String level, String title, int lessons, int items, int problems,
            int checkpointItems) {
    }

    public record TrackSummary(String slug, String title, List<LevelSummary> levels) {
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
                  (select count(*) from practice_item x where x.track_slug = l.track_slug and x.level = l.level),
                  (select count(*) from track_problem x where x.track_slug = l.track_slug and x.level = l.level),
                  coalesce((select jsonb_array_length(c.items) from track_checkpoint c
                     where c.track_slug = l.track_slug and c.level = l.level), 0)
                from track_level l order by l.track_slug, l.position""")
                .query((rs, n) -> {
                    List<LevelSummary> list = levels.get(rs.getString(1));
                    if (list != null) {
                        list.add(new LevelSummary(rs.getString(2), rs.getString(3), rs.getInt(4), rs.getInt(5),
                                rs.getInt(6), rs.getInt(7)));
                    }
                    return null;
                }).list();
        return List.copyOf(out.values());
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
}
