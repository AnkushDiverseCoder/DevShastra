package dev.devshastra.cache;

/** A point-in-time view of cache counters. Counters are updated concurrently, so treat them as approximate. */
public record CacheStats(long hits, long misses, long evictions, int size, int capacity) {

    public long requests() {
        return hits + misses;
    }

    /** Fraction of lookups served from the cache, between 0.0 and 1.0. */
    public double hitRate() {
        long requests = requests();
        return requests == 0 ? 0.0 : (double) hits / requests;
    }

    @Override
    public String toString() {
        return "hits=%d misses=%d hitRate=%.1f%% evictions=%d size=%d/%d"
                .formatted(hits, misses, hitRate() * 100, evictions, size, capacity);
    }
}
