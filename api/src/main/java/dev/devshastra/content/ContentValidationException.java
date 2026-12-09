package dev.devshastra.content;

import java.util.List;

/** The content folder breaks one or more rules. Lists every problem so they can be fixed in one go. */
public class ContentValidationException extends RuntimeException {

    private final List<String> errors;

    public ContentValidationException(List<String> errors) {
        super("The content folder has " + errors.size() + " problem(s)");
        this.errors = List.copyOf(errors);
    }

    public List<String> errors() {
        return errors;
    }
}
