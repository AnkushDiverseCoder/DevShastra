package dev.devshastra.catalog;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;

/**
 * The site's motto in code: quality over quantity. A topic or project can be published only
 * when every rule here passes. Drafts may break the rules while they are being written.
 */
public final class QualityRules {

    public static final int MEDIUM = 15;
    public static final int HARD = 20;
    public static final int ADVANCED = 15;
    public static final int TOTAL = MEDIUM + HARD + ADVANCED;

    private QualityRules() {
    }

    public static List<String> checkTopic(String lessonMdx, String cheatsheetMdx, List<DocLink> docs,
            LevelCounts counts) {
        List<String> issues = new ArrayList<>();
        if (isBlank(lessonMdx)) {
            issues.add("The lesson is empty.");
        }
        if (isBlank(cheatsheetMdx)) {
            issues.add("The cheat sheet is empty.");
        }
        if (docs.isEmpty()) {
            issues.add("Add at least one official documentation link.");
        }
        if (counts.medium() != MEDIUM) {
            issues.add("Needs " + MEDIUM + " Medium questions (has " + counts.medium() + ").");
        }
        if (counts.hard() != HARD) {
            issues.add("Needs " + HARD + " Hard questions (has " + counts.hard() + ").");
        }
        if (counts.advanced() != ADVANCED) {
            issues.add("Needs " + ADVANCED + " Advanced questions (has " + counts.advanced() + ").");
        }
        return issues;
    }

    public static List<String> checkProject(String summary, String readmeMdx, boolean hasCode, List<String> tags) {
        List<String> issues = new ArrayList<>();
        if (isBlank(summary)) {
            issues.add("The summary is empty.");
        }
        if (isBlank(readmeMdx)) {
            issues.add("The README is empty.");
        }
        if (!hasCode) {
            issues.add("Upload the project's code ZIP.");
        }
        if (tags.isEmpty()) {
            issues.add("Add at least one tag.");
        }
        return issues;
    }

    /** Only absolute https links count as documentation links. */
    public static boolean isDocsUrl(String url) {
        if (isBlank(url)) {
            return false;
        }
        try {
            URI uri = URI.create(url.trim());
            return "https".equals(uri.getScheme()) && uri.getHost() != null;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
