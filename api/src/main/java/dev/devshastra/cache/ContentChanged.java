package dev.devshastra.cache;

import java.util.LinkedHashSet;
import java.util.Set;

/**
 * Published after content changes. Lists the web cache tags to refresh and the page paths to
 * warm so the next visitor gets the fresh page from cache.
 */
public record ContentChanged(Set<String> tags, Set<String> paths) {

    public static final String ALL = "content";

    public static Builder builder() {
        return new Builder();
    }

    public static ContentChanged everything() {
        return new ContentChanged(Set.of(ALL), Set.of());
    }

    public static final class Builder {
        private final Set<String> tags = new LinkedHashSet<>();
        private final Set<String> paths = new LinkedHashSet<>();

        public Builder sections() {
            tags.add("sections");
            paths.add("/");
            return this;
        }

        public Builder section(String slug) {
            tags.add("section:" + slug);
            paths.add("/" + slug);
            return this;
        }

        public Builder topic(String sectionSlug, String topicSlug) {
            tags.add("topic:" + sectionSlug + "/" + topicSlug);
            paths.add("/" + sectionSlug + "/" + topicSlug);
            paths.add("/" + sectionSlug + "/" + topicSlug + "/cheatsheet");
            // The prerequisite map and the tricky-code page are built from topics and questions.
            tags.add("map");
            tags.add("tricky");
            paths.add("/map");
            paths.add("/tricky-code");
            paths.add("/tricky-code/" + sectionSlug + "/" + topicSlug);
            return this;
        }

        public Builder projects() {
            tags.add("projects");
            paths.add("/projects");
            return this;
        }

        public Builder project(String slug) {
            tags.add("project:" + slug);
            paths.add("/projects/" + slug);
            return this;
        }

        public Builder templates() {
            tags.add("projects");
            paths.add("/templates");
            return this;
        }

        /** The list page of one library, e.g. "errors". */
        public Builder library(String kindPath) {
            tags.add("library:" + kindPath);
            paths.add("/" + kindPath);
            paths.add("/library");
            return this;
        }

        public Builder entry(String kindPath, String slug) {
            tags.add("entry:" + kindPath + "/" + slug);
            paths.add("/" + kindPath + "/" + slug);
            return this;
        }

        public Builder sitemap() {
            tags.add("sitemap");
            return this;
        }

        public ContentChanged build() {
            return new ContentChanged(Set.copyOf(tags), Set.copyOf(paths));
        }
    }
}
