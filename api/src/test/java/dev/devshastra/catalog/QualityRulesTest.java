package dev.devshastra.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

class QualityRulesTest {

    private static final List<DocLink> DOCS = List.of(new DocLink("Docs", "https://docs.oracle.com/"));

    @Test
    void completeComparisonPasses() {
        String body = "## At a glance\n|a|b|\n\n## When to use which\ntext";
        assertThat(QualityRules.checkEntry(EntryKind.COMPARE, "summary", body, DOCS)).isEmpty();
    }

    @Test
    void numberedHeadingsCountAndCodeBlocksAreIgnored() {
        String body = """
                ```text
                ## Summary
                ```
                ## 1. Problem and myths
                ## 2) Requirements
                """;
        List<String> issues = QualityRules.checkEntry(EntryKind.BREAKDOWN, "s", body, DOCS);
        assertThat(issues).noneMatch(i -> i.contains("Problem and myths") || i.contains("Requirements"));
        assertThat(issues).anyMatch(i -> i.contains("## Summary"));
    }

    @Test
    void internalsNeedADiagramAndDocs() {
        String body = "## The big picture\ntext\n## Step by step\ntext";
        assertThat(QualityRules.checkEntry(EntryKind.INTERNALS, "s", body, List.of()))
                .containsExactly("Add at least one diagram (a ```mermaid block).",
                        "Add at least one official documentation link.");
    }

    @Test
    void emptyEntryListsEveryProblem() {
        assertThat(QualityRules.checkEntry(EntryKind.ERROR, "", "", List.of()))
                .containsExactly("The summary is empty.", "The body is empty.",
                        "Add at least one official documentation link.");
    }
}
