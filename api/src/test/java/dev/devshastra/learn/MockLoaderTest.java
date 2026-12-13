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

class MockLoaderTest {

    @TempDir
    Path root;

    private final TrackLoader tracks = new TrackLoader();
    private final MockLoader loader = new MockLoader();

    private void write(String path, String text) throws IOException {
        Path p = root.resolve(path);
        Files.createDirectories(p.getParent());
        Files.writeString(p, text);
    }

    private List<TrackData> validTrack(List<String> errors) throws IOException {
        write("tracks.yaml", "- slug: db\n  title: Databases\n");
        write("tracks/db/track.yaml", """
                roadmap: |
                  Learn things.
                levels:
                  basic: { title: Basic, summary: Start here. }
                  intermediate: { title: Intermediate, summary: Go on. }
                  advanced: { title: Advanced, summary: Go deep. }
                  interview: { title: Interview-ready, summary: Get ready. }
                """);
        write("tracks/db/basic/practice/01-warm-up.yaml", """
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
                    topic: select
                  - id: q-card
                    type: flashcard
                    prompt: Front
                    back: Back
                    explanation: Because.
                    docs: https://www.postgresql.org/docs/current/sql-select.html
                    review: needs-human-review
                """);
        return tracks.load(root, Set.of(), errors);
    }

    private static final String INLINE = """
                  - id: m-two
                    type: mcq
                    prompt: Two plus two?
                    options: ['3', '4']
                    answer: 1
                    explanation: 2 + 2 = 4.
                    docs: https://www.postgresql.org/docs/current/functions-math.html
                    review: needs-human-review
                    topic: arithmetic
            """;

    @Test
    void loadsTimedSectionsWithRefsAndInlineItems() throws IOException {
        List<String> errors = new ArrayList<>();
        List<TrackData> t = validTrack(errors);
        write("mocks/01-first.yaml", """
                title: First mock
                track: db
                negative: 0.25
                sections:
                  - title: SQL
                    minutes: 5
                    marks: 2
                    items:
                      - ref: q-one
                  - title: Maths
                    minutes: 10
                    items:
                """ + INLINE);
        write("speed.yaml", "- topic: arithmetic\n  label: Arithmetic\n  seconds: 30\n");
        List<Mock.Definition> mocks = loader.load(root, t, errors);
        List<Mock.SpeedTarget> speed = loader.loadSpeed(root, t, mocks, errors);
        assertThat(errors).isEmpty();
        assertThat(mocks).hasSize(1);
        Mock.Definition m = mocks.getFirst();
        assertThat(m.slug()).isEqualTo("first");
        assertThat(m.timed()).isTrue();
        assertThat(m.minutes()).isEqualTo(15);
        assertThat(m.maxScore()).isEqualTo(3.0);
        assertThat(m.sections().getFirst().questionMarks()).isEqualTo(2.0);
        assertThat(m.sections().getFirst().targetSeconds()).isEqualTo(300);
        assertThat(speed).containsExactly(new Mock.SpeedTarget("arithmetic", "Arithmetic", 30));
    }

    @Test
    void rejectsMixedTimingUnknownRefsFlashcardsAndDuplicateIds() throws IOException {
        List<String> errors = new ArrayList<>();
        List<TrackData> t = validTrack(errors);
        write("mocks/01-bad.yaml", """
                title: Bad
                track: nope
                negative: 2
                sections:
                  - title: A
                    minutes: 5
                    items:
                      - ref: q-missing
                      - ref: q-card
                  - title: B
                    items:
                      - ref: q-one
                    problems: [db/basic/none]
                """);
        write("mocks/02-dupe.yaml", """
                title: Dupe
                track: db
                minutes: 10
                sections:
                  - title: A
                    items:
                      - id: q-one
                        type: mcq
                        prompt: Again.
                        options: [a, b]
                        answer: 0
                        explanation: x
                        docs: https://www.postgresql.org/docs/current/sql-select.html
                        review: needs-human-review
                """);
        write("mocks/bad-name.yaml", "title: x\n");
        write("speed.yaml", "- topic: nothing\n  label: Nothing\n  seconds: 3\n");
        List<Mock.Definition> mocks = loader.load(root, t, errors);
        loader.loadSpeed(root, t, mocks, errors);
        assertThat(mocks).isEmpty();
        assertThat(String.join("\n", errors))
                .contains("track must be a track slug")
                .contains("negative must be between 0 and 1")
                .contains("every section or to none")
                .contains("ref q-missing is not a practice or checkpoint item")
                .contains("q-card is a flashcard")
                .contains("problem db/basic/none does not exist")
                .contains("q-one")
                .contains("mock files must be named like")
                .contains("speed.yaml › nothing: topic must be");
    }

    @Test
    void untimedMocksNeedMinutes() throws IOException {
        List<String> errors = new ArrayList<>();
        List<TrackData> t = validTrack(errors);
        write("mocks/01-free.yaml", "title: Free\ntrack: db\nsections:\n  - title: A\n    items:\n      - ref: q-one\n");
        assertThat(loader.load(root, t, errors)).isEmpty();
        assertThat(errors).anyMatch(e -> e.contains("minutes must be between 1 and 300"));
    }
}
