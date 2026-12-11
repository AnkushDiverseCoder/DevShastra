package dev.devshastra.learn;

import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;

/** Track levels, in study order. Folder names and URLs use {@link #id()}. */
public enum Level {
    BASIC("Basic"), INTERMEDIATE("Intermediate"), ADVANCED("Advanced"), INTERVIEW("Interview-ready");

    private final String label;

    Level(String label) {
        this.label = label;
    }

    public String id() {
        return name().toLowerCase(Locale.ROOT);
    }

    public String label() {
        return label;
    }

    public static Optional<Level> parse(String value) {
        if (value == null) {
            return Optional.empty();
        }
        return Arrays.stream(values()).filter(l -> l.id().equals(value.strip())).findFirst();
    }
}
