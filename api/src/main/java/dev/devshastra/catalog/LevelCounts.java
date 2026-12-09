package dev.devshastra.catalog;

import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.annotation.JsonProperty;

import dev.devshastra.catalog.Repositories.LevelCount;

/** Number of questions per level for one topic. */
public record LevelCounts(long medium, long hard, long advanced) {

    public static final LevelCounts NONE = new LevelCounts(0, 0, 0);

    @JsonProperty("total")
    public long total() {
        return medium + hard + advanced;
    }

    public static LevelCounts of(Collection<Question> questions) {
        long m = 0, h = 0, a = 0;
        for (Question q : questions) {
            switch (q.getLevel()) {
                case MEDIUM -> m++;
                case HARD -> h++;
                case ADVANCED -> a++;
            }
        }
        return new LevelCounts(m, h, a);
    }

    /** Groups raw per-level rows into one {@link LevelCounts} per topic id. */
    public static Map<Long, LevelCounts> byTopic(List<LevelCount> rows) {
        Map<Long, long[]> raw = new HashMap<>();
        for (LevelCount row : rows) {
            long[] c = raw.computeIfAbsent(row.topicId(), id -> new long[3]);
            c[row.level().ordinal()] += row.count();
        }
        Map<Long, LevelCounts> result = new HashMap<>();
        raw.forEach((id, c) -> result.put(id, new LevelCounts(c[0], c[1], c[2])));
        return result;
    }
}
