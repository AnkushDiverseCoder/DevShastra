package dev.devshastra.cache;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.client.RestClient;

import dev.devshastra.catalog.EntryKind;
import dev.devshastra.config.DevShastraProperties;
import dev.devshastra.publicapi.CatalogService;
import dev.devshastra.publicapi.PublicDtos.Sitemap;

/**
 * Keeps the Next.js cache in step with the database. After a change commits, it tells the web
 * app which cache tags are stale, then requests the affected pages so they are rebuilt before
 * a visitor asks for them. Runs on a virtual thread and never blocks the admin request.
 */
@Component
public class WebCacheSync {

    private static final Logger log = LoggerFactory.getLogger(WebCacheSync.class);

    private final RestClient client;
    private final String secret;
    private final boolean enabled;
    private final CatalogService catalog;

    public WebCacheSync(DevShastraProperties props, CatalogService catalog) {
        this.catalog = catalog;
        String baseUrl = props.web().internalUrl();
        this.secret = props.web().revalidateSecret();
        this.enabled = baseUrl != null && !baseUrl.isBlank() && secret != null && !secret.isBlank();
        // HTTP/1.1: the JDK client otherwise sends an h2c upgrade that Node closes on POST requests.
        HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(3)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(30));
        this.client = RestClient.builder().baseUrl(enabled ? baseUrl : "http://localhost").requestFactory(factory).build();
        if (!enabled) {
            log.warn("WEB_INTERNAL_URL or REVALIDATE_SECRET is not set: the web cache will not refresh after edits.");
        }
    }

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onContentChanged(ContentChanged event) {
        if (!enabled) {
            return;
        }
        try {
            client.post().uri("/internal/revalidate")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("x-revalidate-secret", secret)
                    .body(Map.of("tags", event.tags()))
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception e) {
            log.warn("Could not refresh web cache for {}: {}", event.tags(), e.getMessage());
            return;
        }
        List<String> paths = event.tags().contains(ContentChanged.ALL) ? allPaths() : List.copyOf(event.paths());
        warm(paths);
        log.info("Web cache refreshed: tags={}, warmed {} pages", event.tags(), paths.size());
    }

    /** Requests each page once so it is rendered and cached before real visitors arrive. */
    private void warm(List<String> paths) {
        for (String path : paths) {
            try {
                client.get().uri(path).retrieve().toBodilessEntity();
            } catch (Exception e) {
                // A 404 is expected for pages that no longer exist; anything else is only logged.
                log.debug("Warm-up of {} failed: {}", path, e.getMessage());
            }
        }
    }

    private List<String> allPaths() {
        Sitemap map = catalog.sitemap();
        List<String> paths = new ArrayList<>();
        paths.add("/");
        paths.add("/projects");
        map.sections().forEach(s -> paths.add("/" + s));
        map.topics().forEach(t -> {
            paths.add("/" + t.sectionSlug() + "/" + t.slug());
            paths.add("/" + t.sectionSlug() + "/" + t.slug() + "/cheatsheet");
        });
        map.projects().forEach(p -> paths.add("/projects/" + p));
        paths.add("/templates");
        paths.add("/library");
        paths.add("/map");
        paths.add("/tricky-code");
        catalog.trickyCode().forEach(t -> paths.add("/tricky-code/" + t.sectionSlug() + "/" + t.topicSlug()));
        for (EntryKind k : EntryKind.values()) {
            paths.add("/" + k.path());
        }
        map.entries().forEach(e -> paths.add("/" + e));
        return paths;
    }
}
