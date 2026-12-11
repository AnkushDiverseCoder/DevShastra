package dev.devshastra.learn;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import dev.devshastra.learn.TrackBundle.TrackData;

class TrackLoaderTest {

    @TempDir
    Path root;

    private final TrackLoader loader = new TrackLoader();

    private static final String TRACK_YAML = """
            roadmap: |
              Learn things.
            levels:
              basic: { title: Basic, summary: Start here. }
              intermediate: { title: Intermediate, summary: Go on. }
              advanced: { title: Advanced, summary: Go deep. }
              interview: { title: Interview-ready, summary: Get ready. }
            """;

    private static final String LESSON = """
            ---
            title: First lesson
            summary: The first one.
            estimated_minutes: 10
            review: needs-human-review
            docs:
              - title: PostgreSQL SELECT
                url: https://www.postgresql.org/docs/current/sql-select.html
            ---
            ## TL;DR
            Hello.
            """;

    private static final String SET = """
            title: Warm-up
            items:
              - id: q-one
                type: mcq
                prompt: Pick b.
                options: [a, b]
                answer: 1
                explanation: Because.
                docs: https://www.postgresql.org/docs/current/sql-select.html
                review: needs-human-review
            """;

    private void write(String path, String text) throws IOException {
        Path p = root.resolve(path);
        Files.createDirectories(p.getParent());
        Files.writeString(p, text);
    }

    private void validTrack() throws IOException {
        write("tracks.yaml", "- slug: db\n  title: Databases\n");
        write("tracks/db/track.yaml", TRACK_YAML);
        write("tracks/db/basic/lessons/01-first.mdx", LESSON);
        write("tracks/db/basic/practice/01-warm-up.yaml", SET);
    }

    @Test
    void loadsAValidTrack() throws IOException {
        validTrack();
        List<String> errors = new ArrayList<>();
        List<TrackData> tracks = loader.load(root, Set.of(), errors);
        assertThat(errors).isEmpty();
        assertThat(tracks).hasSize(1);
        TrackData t = tracks.getFirst();
        assertThat(t.passMark()).isEqualTo(70);
        assertThat(t.levels()).hasSize(4);
        assertThat(t.levels().getFirst().lessons().getFirst().bodyMdx()).startsWith("## TL;DR");
        assertThat(t.levels().getFirst().sets().getFirst().items()).hasSize(1);
    }

    @Test
    void reportsMissingPrerequisiteAndBadItems() throws IOException {
        validTrack();
        write("tracks/db/basic/lessons/02-second.mdx", LESSON.replace("review: needs-human-review",
                "review: needs-human-review\nprerequisites: [db/basic/nope]"));
        write("tracks/db/basic/practice/02-bad.yaml", """
                title: Bad
                items:
                  - id: q-one
                    type: mcq
                    prompt: Duplicate id and bad answer.
                    options: [a, b]
                    answer: 5
                    explanation: x
                    docs: https://www.postgresql.org/docs/current/
                    review: verified
                  - id: q-blank
                    type: fill_blank
                    prompt: No blanks here.
                    blanks: [[x]]
                    explanation: x
                    docs: http://insecure.example
                    review: maybe
                """);
        List<String> errors = new ArrayList<>();
        loader.load(root, Set.of(), errors);
        assertThat(String.join("\n", errors))
                .contains("prerequisite 'db/basic/nope' does not exist")
                .contains("item id is already used")
                .contains("answer must be the 0-based index")
                .contains("fill_blank prompt needs at least one ___")
                .contains("docs must be an https link")
                .contains("review must be");
    }

    @Test
    void requiresAllFourLevelsAndKnownFolders() throws IOException {
        validTrack();
        write("tracks/db/track.yaml", "roadmap: x\nlevels:\n  basic: { title: Basic, summary: s }\n");
        write("tracks/db/expert/lessons/01-x.mdx", LESSON);
        write("tracks/stray/track.yaml", TRACK_YAML);
        List<String> errors = new ArrayList<>();
        loader.load(root, Set.of(), errors);
        assertThat(String.join("\n", errors))
                .contains("levels.intermediate: every level needs a title and a summary")
                .contains("expert/: folder must be a level")
                .contains("tracks/stray/: folder is not listed in tracks.yaml");
    }

    @Test
    void checksLessonIdAndLibraryTopic() throws IOException {
        validTrack();
        write("tracks/db/basic/lessons/01-first.mdx", LESSON.replace("title: First lesson",
                "id: db/basic/other\ntitle: First lesson\ntopic: java-core/nope"));
        List<String> errors = new ArrayList<>();
        loader.load(root, Set.of("java-core/data-types"), errors);
        assertThat(String.join("\n", errors))
                .contains("id must be 'db/basic/first'")
                .contains("library topic 'java-core/nope' does not exist");
    }

    @Test
    void splitsFrontMatter() {
        assertThat(TrackLoader.splitFrontMatter("---\na: 1\n---\nbody")).containsExactly("a: 1", "body");
        assertThat(TrackLoader.splitFrontMatter("no front matter")).isNull();
    }
}
