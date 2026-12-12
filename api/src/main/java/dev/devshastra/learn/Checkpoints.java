package dev.devshastra.learn;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Component;

import dev.devshastra.common.ApiExceptions;
import dev.devshastra.learn.TrackStore.CheckpointRow;
import tools.jackson.databind.JsonNode;

/**
 * Level checkpoints and the hard gate.
 *
 * <p>Gate rule: a level is open when no earlier level has a checkpoint. Otherwise let G be the nearest earlier
 * level with a checkpoint: the level opens once the learner has passed the checkpoint of G or of any later level
 * (so passing a later checkpoint, "testing out", also opens what comes before it). Checkpoints themselves are
 * never locked. Guests are never gated. The web app mirrors this rule ({@code web/src/lib/learn/gate.ts}); both
 * pass {@code shared/gate-vectors.json}.
 */
@Component
public class Checkpoints {

    /** A question as the browser receives it: no answers, no explanation. */
    public record Question(String id, String type, String prompt, String code, String codeLang, List<String> options,
            Integer blanks, String topic) {
    }

    public record View(String track, String trackTitle, String level, String levelLabel, String title, String summary,
            int minutes, int passMark, List<Question> questions) {
    }

    public record TopicScore(String topic, int correct, int total) {
    }

    public record Result(int correct, int total, int score, int passMark, boolean passed, List<TopicScore> topics) {
    }

    private final TrackStore tracks;
    private final LearnerStore learners;

    public Checkpoints(TrackStore tracks, LearnerStore learners) {
        this.tracks = tracks;
        this.learners = learners;
    }

    public View view(String track, String level) {
        CheckpointRow cp = find(track, level);
        List<Question> questions = cp.items().stream().map(i -> new Question(i.id(), i.type(),
                i.prompt(), i.code(), i.codeLang(), i.options(),
                i.itemType() == ItemType.FILL_BLANK ? PracticeItem.countBlanks(i.prompt()) : null, i.mistakeTopic()))
                .toList();
        return new View(cp.track(), cp.trackTitle(), cp.level(), Level.parse(cp.level()).orElseThrow().label(),
                cp.title(), cp.summary(), cp.minutes(), cp.passMark(), questions);
    }

    /** Grades every item. A missing answer counts as wrong; a malformed one is a 400. */
    public Result grade(String track, String level, JsonNode answers) {
        CheckpointRow cp = find(track, level);
        if (answers == null || !answers.isObject()) {
            throw new ApiExceptions.BadRequest("answers must be an object of item id to answer.");
        }
        int correct = 0;
        Map<String, int[]> byTopic = new LinkedHashMap<>();
        for (PracticeItem item : cp.items()) {
            JsonNode a = answers.get(item.id());
            boolean ok = a != null && !a.isNull() && Grading.isCorrect(item, a);
            if (ok) {
                correct++;
            }
            int[] t = byTopic.computeIfAbsent(item.mistakeTopic(), k -> new int[2]);
            t[0] += ok ? 1 : 0;
            t[1]++;
        }
        int total = cp.items().size();
        int score = Math.round(correct * 100f / total);
        List<TopicScore> topics = new ArrayList<>();
        byTopic.forEach((k, v) -> topics.add(new TopicScore(k, v[0], v[1])));
        return new Result(correct, total, score, cp.passMark(), score >= cp.passMark(), topics);
    }

    // ---- Gate ----

    /** The pure rule; see the class comment. */
    static boolean unlocked(Collection<Level> withCheckpoint, Collection<Level> passed, Level level) {
        Optional<Level> gate = withCheckpoint.stream().filter(c -> c.ordinal() < level.ordinal())
                .max(Enum::compareTo);
        return gate.isEmpty() || passed.stream().anyMatch(p -> p.ordinal() >= gate.get().ordinal());
    }

    /** The gate for a signed-in learner. Unknown levels are treated as open (the caller 404s on them anyway). */
    public boolean unlocked(UUID learner, String track, String level) {
        Level l = Level.parse(level).orElse(null);
        if (l == null) {
            return true;
        }
        List<Level> with = tracks.checkpointLevels(track);
        if (with.stream().noneMatch(c -> c.ordinal() < l.ordinal())) {
            return true;
        }
        return unlocked(with, learners.passedLevels(learner, track), l);
    }

    /** Throws 403 when the level is locked for this learner, naming the checkpoint that opens it. */
    public void requireUnlocked(UUID learner, String track, String level) {
        if (!unlocked(learner, track, level)) {
            Level l = Level.parse(level).orElseThrow();
            Level gate = tracks.checkpointLevels(track).stream().filter(c -> c.ordinal() < l.ordinal())
                    .max(Enum::compareTo).orElseThrow();
            throw new ApiExceptions.Locked("This level is locked. Pass the " + gate.label() + " checkpoint to open it.");
        }
    }

    private CheckpointRow find(String track, String level) {
        return tracks.checkpoint(track, level).orElseThrow(() -> ApiExceptions.notFound("Checkpoint"));
    }
}
