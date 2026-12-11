package dev.devshastra.learn;

import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;

/** Practice item types. Written in content as snake_case: {@code mcq}, {@code multi_select} and so on. */
public enum ItemType {
    MCQ, MULTI_SELECT, OUTPUT_PREDICTION, FILL_BLANK, FLASHCARD;

    public String id() {
        return name().toLowerCase(Locale.ROOT);
    }

    public static Optional<ItemType> parse(String value) {
        if (value == null) {
            return Optional.empty();
        }
        return Arrays.stream(values()).filter(t -> t.id().equals(value.strip())).findFirst();
    }
}
