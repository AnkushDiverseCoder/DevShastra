package dev.devshastra.catalog;

import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * The kinds of library entry. Each kind has a URL segment (also its content folder name) and the
 * H2 headings its body must contain before it can be published, so every entry of a kind
 * follows the same format.
 */
public enum EntryKind {

    COMPARE("compare", "X vs Y", List.of("At a glance", "When to use which")),

    ERROR("errors", "Error encyclopedia", List.of("What it means", "Why it happens", "How to fix it",
            "How to prevent it")),

    INTERNALS("internals", "Under the hood", List.of("The big picture", "Step by step")),

    BREAKDOWN("breakdowns", "System design breakdowns", List.of(
            "Problem and myths",
            "Requirements",
            "Capacity estimation",
            "Data model",
            "API design",
            "Architecture",
            "Deep dives",
            "Trade-offs and interview tips",
            "Summary"));

    private final String path;
    private final String label;
    private final List<String> requiredHeadings;

    EntryKind(String path, String label, List<String> requiredHeadings) {
        this.path = path;
        this.label = label;
        this.requiredHeadings = requiredHeadings;
    }

    /** URL segment and content folder name, e.g. "errors". */
    public String path() {
        return path;
    }

    public String label() {
        return label;
    }

    public List<String> requiredHeadings() {
        return requiredHeadings;
    }

    /** Accepts the URL segment ("errors") or the enum name ("ERROR"), any case. */
    public static Optional<EntryKind> parse(String value) {
        if (value == null) {
            return Optional.empty();
        }
        String v = value.strip().toLowerCase(Locale.ROOT);
        for (EntryKind k : values()) {
            if (k.path.equals(v) || k.name().toLowerCase(Locale.ROOT).equals(v)) {
                return Optional.of(k);
            }
        }
        return Optional.empty();
    }
}
