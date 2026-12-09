package dev.devshastra.content;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * The YAML file formats of the content folder. Unknown fields are rejected, so a typo in a
 * field name fails loudly instead of silently losing data.
 *
 * <pre>
 * content/
 *   sections.yaml                      list of SectionFile
 *   java-core/01-how-java-runs/
 *     meta.yaml                        TopicMetaFile
 *     lesson.mdx                       required
 *     cheatsheet.mdx                   optional for drafts
 *     questions.yaml                   list of QuestionFile
 *   projects/lru-cache/
 *     project.yaml                     ProjectFile (kind: project | template)
 *     README.mdx                       required
 *     code/                            the project's source, zipped on import
 *   library/
 *     compare/arraylist-vs-linkedlist/  one folder per entry; kinds: compare, errors, internals, breakdowns
 *       entry.yaml                     EntryFile
 *       body.mdx                       required
 * </pre>
 */
public final class ContentFiles {

    private ContentFiles() {
    }

    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record SectionFile(String slug, String title, String tagline, String icon) {
    }

    public record DocFile(String title, String url) {
    }

    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record TopicMetaFile(String title, String summary, Integer readMinutes, String status,
            List<String> prerequisites, List<DocFile> docs, List<String> tags) {
    }

    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record QuestionFile(String id, String level, String type, String question,
            @JsonProperty("short") String shortAnswer, String answer, String code, String codeLang,
            List<String> followUps, List<String> mistakes, String docs, List<String> tags) {
    }

    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record ProjectFile(String title, String summary, String kind, String level, String status,
            String section, List<String> topics, List<String> tags, List<String> stack, String scaleTarget) {
    }

    @JsonInclude(JsonInclude.Include.NON_EMPTY)
    public record EntryFile(String title, String summary, String status, String section, List<String> topics,
            List<String> tags, List<DocFile> docs) {
    }
}
