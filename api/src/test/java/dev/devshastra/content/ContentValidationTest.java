package dev.devshastra.content;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.fail;

import java.nio.file.Path;

import org.junit.jupiter.api.Test;

import dev.devshastra.learn.TrackLoader;

/**
 * Validates the real content/ folder with the same loader the API imports with.
 * Run from the repo root with {@code npm run content:validate}; CI runs it on every push.
 */
class ContentValidationTest {

    @Test
    void contentFolderIsValid() {
        ContentLoader loader = new ContentLoader(new TrackLoader(), new dev.devshastra.learn.MockLoader());
        try {
            ContentBundle bundle = loader.load(Path.of("../content"));
            System.out.printf("content: %d sections, %d topics, %d questions, %d projects, %d entries, %d tracks, %d practice items, %d problems, %d checkpoints%n",
                    bundle.sections().size(), bundle.topicCount(), bundle.questionCount(), bundle.projects().size(),
                    bundle.entries().size(), bundle.tracks().size(), bundle.practiceItemCount(), bundle.problemCount(),
                    bundle.tracks().stream().flatMap(t -> t.levels().stream()).filter(l -> l.checkpoint() != null).count());
            assertThat(bundle.sections()).isNotEmpty();
            assertThat(bundle.incomplete()).as("library pages that break a quality rule").isEmpty();
        } catch (ContentValidationException e) {
            fail("content/ has " + e.errors().size() + " problem(s):\n  - " + String.join("\n  - ", e.errors()));
        }
    }
}
