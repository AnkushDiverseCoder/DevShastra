package dev.devshastra.learn;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * One practice item, exactly as written in a practice set file. The same record is stored as JSON
 * in {@code practice_item.payload} and read back to grade attempts, so content and grading never drift.
 *
 * <p>Fields by type:
 * <ul>
 * <li>{@code mcq}: options, answer (0-based index)</li>
 * <li>{@code multi_select}: options, answers (0-based indexes, at least one)</li>
 * <li>{@code output_prediction}: code, expected (exact output), optional accept (other accepted outputs)</li>
 * <li>{@code fill_blank}: prompt with one {@code ___} per blank, blanks (accepted answers per blank), optional caseSensitive</li>
 * <li>{@code flashcard}: prompt (front), back. Self-graded.</li>
 * </ul>
 *
 * <p>An mcq may carry {@code iam}: an IAM scenario (request and policies). Its options are "Allowed" and
 * "Denied", the loader checks the answer with {@link IamPolicy} and shows the scenario as the item's code.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record PracticeItem(
        String id,
        String type,
        String prompt,
        String code,
        String codeLang,
        List<String> options,
        Integer answer,
        List<Integer> answers,
        String expected,
        List<String> accept,
        List<List<String>> blanks,
        Boolean caseSensitive,
        String back,
        String explanation,
        String docs,
        String review,
        List<String> tags,
        String topic,
        tools.jackson.databind.JsonNode iam) {

    public static final String BLANK = "___";

    public PracticeItem withCode(String newCode, String newLang) {
        return new PracticeItem(id, type, prompt, newCode, newLang, options, answer, answers, expected, accept, blanks,
                caseSensitive, back, explanation, docs, review, tags, topic, iam);
    }

    public ItemType itemType() {
        return ItemType.parse(type).orElseThrow(() -> new IllegalStateException("Unknown item type " + type));
    }

    /** Label used to group mistakes: the explicit topic, else the first tag, else "general". */
    public String mistakeTopic() {
        if (topic != null && !topic.isBlank()) {
            return topic.strip();
        }
        return tags == null || tags.isEmpty() ? "general" : tags.getFirst();
    }

    public static int countBlanks(String prompt) {
        if (prompt == null) {
            return 0;
        }
        int count = 0;
        int at = prompt.indexOf(BLANK);
        while (at >= 0) {
            count++;
            at = prompt.indexOf(BLANK, at + BLANK.length());
        }
        return count;
    }
}
