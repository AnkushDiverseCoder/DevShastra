package dev.devshastra.catalog;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;

/**
 * The site's motto in code: quality over quantity. What a finished topic, project or library entry
 * contains. The rules never block a page from going live: the admin console lists what is missing,
 * and content validation fails when the content/ folder breaks one.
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

    /**
     * Library entries need a summary, a body with every heading of their kind's format, at least
     * one official docs link, and (for under-the-hood entries) at least one diagram.
     */
    public static List<String> checkEntry(EntryKind kind, String summary, String bodyMdx, List<DocLink> docs) {
        List<String> issues = new ArrayList<>();
        if (isBlank(summary)) {
            issues.add("The summary is empty.");
        }
        if (isBlank(bodyMdx)) {
            issues.add("The body is empty.");
        } else {
            List<String> headings = headings(bodyMdx);
            for (String required : kind.requiredHeadings()) {
                String want = required.toLowerCase(java.util.Locale.ROOT);
                if (headings.stream().noneMatch(h -> h.startsWith(want))) {
                    issues.add("Add the section \"## " + required + "\".");
                }
            }
            if (kind == EntryKind.INTERNALS && !bodyMdx.contains("```mermaid")) {
                issues.add("Add at least one diagram (a ```mermaid block).");
            }
        }
        if (docs.isEmpty()) {
            issues.add("Add at least one official documentation link.");
        }
        return issues;
    }

    /** H2 headings in lower case, without a leading number like "3." or "3)". Code blocks are skipped. */
    static List<String> headings(String mdx) {
        List<String> out = new ArrayList<>();
        boolean inCode = false;
        for (String line : mdx.split("\\R")) {
            String t = line.strip();
            if (t.startsWith("```")) {
                inCode = !inCode;
            } else if (!inCode && t.startsWith("## ")) {
                out.add(t.substring(3).strip().replaceFirst("^\\d+[.)]\\s*", "").toLowerCase(java.util.Locale.ROOT));
            }
        }
        return out;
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
