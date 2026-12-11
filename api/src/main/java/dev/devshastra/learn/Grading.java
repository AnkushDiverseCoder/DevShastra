package dev.devshastra.learn;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

import dev.devshastra.common.ApiExceptions;
import tools.jackson.databind.JsonNode;

/**
 * Authoritative grading of practice answers. The web app mirrors these rules for instant feedback
 * ({@code web/src/lib/learn/grading.ts}); both must pass {@code shared/grading-vectors.json}.
 *
 * <p>Answer shapes: mcq {@code {"choice": 1}}, multi_select {@code {"choices": [0, 2]}},
 * output_prediction {@code {"text": "..."}}, fill_blank {@code {"blanks": ["...", "..."]}},
 * flashcard {@code {"knew": true}}.
 */
public final class Grading {

    private static final Pattern SPACES = Pattern.compile("\\s+");
    private static final Pattern TRAILING = Pattern.compile("[ \\t]+$", Pattern.MULTILINE);

    private Grading() {
    }

    public static boolean isCorrect(PracticeItem item, JsonNode answer) {
        if (answer == null || !answer.isObject()) {
            throw new ApiExceptions.BadRequest("The answer must be a JSON object.");
        }
        return switch (item.itemType()) {
            case MCQ -> intField(answer, "choice") == item.answer();
            case MULTI_SELECT -> choices(answer).equals(new HashSet<>(item.answers()));
            case OUTPUT_PREDICTION -> outputMatches(item, textField(answer, "text"));
            case FILL_BLANK -> blanksMatch(item, answer);
            case FLASHCARD -> {
                JsonNode knew = answer.get("knew");
                if (knew == null || !knew.isBoolean()) {
                    throw new ApiExceptions.BadRequest("A flashcard answer needs \"knew\": true or false.");
                }
                yield knew.booleanValue();
            }
        };
    }

    /** CRLF to LF, trailing spaces removed from every line, blank lines removed at both ends. */
    public static String normalizeOutput(String text) {
        String s = text.replace("\r\n", "\n").replace('\r', '\n');
        s = TRAILING.matcher(s).replaceAll("");
        return s.replaceAll("^\\n+", "").replaceAll("\\n+$", "");
    }

    /** Trimmed, inner whitespace collapsed to one space, lower-cased unless case matters. */
    public static String normalizeBlank(String text, boolean caseSensitive) {
        String s = SPACES.matcher(text.strip()).replaceAll(" ");
        return caseSensitive ? s : s.toLowerCase(Locale.ROOT);
    }

    private static boolean outputMatches(PracticeItem item, String text) {
        String given = normalizeOutput(text);
        if (given.equals(normalizeOutput(item.expected()))) {
            return true;
        }
        return item.accept() != null && item.accept().stream().anyMatch(a -> given.equals(normalizeOutput(a)));
    }

    private static boolean blanksMatch(PracticeItem item, JsonNode answer) {
        JsonNode given = answer.get("blanks");
        List<List<String>> expected = item.blanks();
        if (given == null || !given.isArray() || given.size() != expected.size()) {
            throw new ApiExceptions.BadRequest("Answer every blank (" + expected.size() + " expected).");
        }
        boolean cs = Boolean.TRUE.equals(item.caseSensitive());
        for (int i = 0; i < expected.size(); i++) {
            JsonNode g = given.get(i);
            if (g == null || !g.isString()) {
                throw new ApiExceptions.BadRequest("Each blank must be text.");
            }
            String value = normalizeBlank(g.asString(), cs);
            if (expected.get(i).stream().noneMatch(e -> normalizeBlank(e, cs).equals(value))) {
                return false;
            }
        }
        return true;
    }

    private static int intField(JsonNode answer, String name) {
        JsonNode n = answer.get(name);
        if (n == null || !n.isInt()) {
            throw new ApiExceptions.BadRequest("The answer needs \"" + name + "\" as a whole number.");
        }
        return n.intValue();
    }

    private static String textField(JsonNode answer, String name) {
        JsonNode n = answer.get(name);
        if (n == null || !n.isString()) {
            throw new ApiExceptions.BadRequest("The answer needs \"" + name + "\" as text.");
        }
        if (n.asString().length() > 10_000) {
            throw new ApiExceptions.BadRequest("The answer is too long.");
        }
        return n.asString();
    }

    private static Set<Integer> choices(JsonNode answer) {
        JsonNode n = answer.get("choices");
        if (n == null || !n.isArray() || n.size() > 20) {
            throw new ApiExceptions.BadRequest("The answer needs \"choices\" as a list of whole numbers.");
        }
        Set<Integer> out = new HashSet<>();
        for (JsonNode c : n) {
            if (!c.isInt()) {
                throw new ApiExceptions.BadRequest("Every choice must be a whole number.");
            }
            out.add(c.intValue());
        }
        return out;
    }
}
