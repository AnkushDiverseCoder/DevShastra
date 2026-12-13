package dev.devshastra.learn;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import dev.devshastra.cache.ContentChanged;
import dev.devshastra.config.DevShastraProperties;

/**
 * Portal tracks are not edited in the admin console yet, so the content folder is their source of
 * truth: on every start the API replaces the track tables from it. Runs after the first-start seed.
 * Invalid content is logged and the tracks already stored are kept.
 */
@Component
@Order(20)
public class TrackSync implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(TrackSync.class);

    private final TrackLoader loader;
    private final TrackStore store;
    private final MockLoader mockLoader;
    private final MockStore mockStore;
    private final JdbcClient jdbc;
    private final TransactionTemplate tx;
    private final ApplicationEventPublisher events;
    private final Path contentDir;

    public TrackSync(TrackLoader loader, TrackStore store, MockLoader mockLoader, MockStore mockStore, JdbcClient jdbc,
            TransactionTemplate tx, ApplicationEventPublisher events, DevShastraProperties props) {
        this.loader = loader;
        this.store = store;
        this.mockLoader = mockLoader;
        this.mockStore = mockStore;
        this.jdbc = jdbc;
        this.tx = tx;
        this.events = events;
        this.contentDir = Path.of(props.content().dir());
    }

    @Override
    public void run(ApplicationArguments args) {
        sync();
    }

    /** What a sync did: the tracks stored, or the problems that kept the stored tracks. */
    public record Result(int tracks, int mocks, List<String> errors) {
    }

    /** Returns the number of tracks stored, or -1 when the folder has errors. */
    public int sync() {
        Result r = syncWithReport();
        return r.errors().isEmpty() ? r.tracks() : -1;
    }

    public Result syncWithReport() {
        Set<String> topicKeys = new HashSet<>(jdbc.sql(
                "select s.slug || '/' || t.slug from topic t join section s on s.id = t.section_id")
                .query(String.class).list());
        List<String> errors = new ArrayList<>();
        var tracks = loader.load(contentDir, topicKeys, errors);
        var targets = loader.loadTargets(contentDir, tracks, errors);
        var mocks = mockLoader.load(contentDir, tracks, errors);
        var speed = mockLoader.loadSpeed(contentDir, tracks, mocks, errors);
        if (!errors.isEmpty()) {
            log.error("Track content is invalid; keeping the stored tracks:\n  - {}", String.join("\n  - ", errors));
            return new Result(0, 0, List.copyOf(errors));
        }
        tx.executeWithoutResult(s -> {
            store.replaceAll(tracks);
            store.replaceTargets(targets);
            mockStore.replaceAll(mocks, speed);
        });
        events.publishEvent(new ContentChanged(Set.of("learn"), Set.of("/learn")));
        log.info("Synced {} portal tracks from {}", tracks.size(), contentDir.toAbsolutePath());
        return new Result(tracks.size(), mocks.size(), List.of());
    }
}
