package dev.devshastra.common;

import java.util.regex.Pattern;

public final class Slugs {

    /** Lowercase words joined by single hyphens, e.g. "collections-internals". */
    public static final String REGEX = "^[a-z0-9]+(?:-[a-z0-9]+)*$";

    /** "section-slug/topic-slug". */
    public static final String TOPIC_KEY_REGEX = "^[a-z0-9]+(?:-[a-z0-9]+)*/[a-z0-9]+(?:-[a-z0-9]+)*$";

    /** Top-level paths used by the site itself; a section cannot take these slugs. */
    public static final java.util.Set<String> RESERVED_SECTION_SLUGS = java.util.Set.of(
            "admin", "api", "internal", "projects", "templates", "search", "library", "compare", "errors",
            "internals", "breakdowns", "tricky-code", "map", "visualizer", "sitemap.xml", "robots.txt",
            "learn", "me", "signin", "privacy", "tracks");

    private static final Pattern SLUG = Pattern.compile(REGEX);
    private static final Pattern TOPIC_KEY = Pattern.compile(TOPIC_KEY_REGEX);

    private Slugs() {
    }

    public static boolean isSlug(String value) {
        return value != null && value.length() <= 120 && SLUG.matcher(value).matches();
    }

    public static boolean isTopicKey(String value) {
        return value != null && TOPIC_KEY.matcher(value).matches();
    }
}
