package dev.devshastra.cache;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.atomic.LongAdder;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Function;

/**
 * A bounded, thread-safe LRU cache.
 *
 * <p>The cache is split into independent segments (lock striping). Each key belongs to one
 * segment, chosen from its hash, and each segment is a {@link LinkedHashMap} in access order
 * guarded by its own lock. Threads working on different segments never block each other.
 *
 * <p>Eviction is LRU <em>within a segment</em>. Across the whole cache it is approximately LRU,
 * which is the usual trade-off for concurrency. The total size never exceeds the capacity.
 *
 * <p>Null keys and null values are not allowed, so {@code get} returning {@code null} always
 * means "not cached".
 */
public final class ConcurrentLruCache<K, V> {

    private final Segment<K, V>[] segments;
    private final int mask;
    private final int capacity;

    private final LongAdder hits = new LongAdder();
    private final LongAdder misses = new LongAdder();
    private final LongAdder evictions = new LongAdder();

    /** Creates a cache with a segment count suited to this machine. */
    public ConcurrentLruCache(int capacity) {
        this(capacity, Runtime.getRuntime().availableProcessors() * 4);
    }

    /**
     * @param capacity    maximum number of entries in the whole cache, at least 1
     * @param concurrency expected number of threads using the cache at once; rounded up to a
     *                    power of two and limited so that every segment holds at least one entry
     */
    @SuppressWarnings("unchecked")
    public ConcurrentLruCache(int capacity, int concurrency) {
        if (capacity < 1) {
            throw new IllegalArgumentException("capacity must be at least 1, was " + capacity);
        }
        if (concurrency < 1) {
            throw new IllegalArgumentException("concurrency must be at least 1, was " + concurrency);
        }
        int segmentCount = Math.min(nextPowerOfTwo(concurrency), Integer.highestOneBit(capacity));
        this.capacity = capacity;
        this.mask = segmentCount - 1;
        this.segments = new Segment[segmentCount];
        int base = capacity / segmentCount;
        int remainder = capacity % segmentCount;
        for (int i = 0; i < segmentCount; i++) {
            // Spread the remainder so the segment capacities add up to exactly `capacity`.
            segments[i] = new Segment<>(base + (i < remainder ? 1 : 0), evictions);
        }
    }

    /** Returns the cached value and marks it as recently used, or {@code null} if absent. */
    public V get(K key) {
        Objects.requireNonNull(key, "key");
        V value = segmentFor(key).get(key);
        (value == null ? misses : hits).increment();
        return value;
    }

    /** Stores a value, evicting the least recently used entry of its segment if needed. */
    public void put(K key, V value) {
        Objects.requireNonNull(key, "key");
        Objects.requireNonNull(value, "value");
        segmentFor(key).put(key, value);
    }

    /**
     * Returns the cached value, or loads, caches and returns it. For a given key the loader
     * runs at most once at a time: concurrent callers for the same key wait for that result.
     *
     * <p>The loader runs while the key's segment is locked, so it must be reasonably fast and
     * must not use this cache itself. If it throws, nothing is cached and the exception is
     * passed on. If it returns {@code null}, nothing is cached and {@code null} is returned.
     */
    public V computeIfAbsent(K key, Function<? super K, ? extends V> loader) {
        Objects.requireNonNull(key, "key");
        Objects.requireNonNull(loader, "loader");
        Segment<K, V> segment = segmentFor(key);
        segment.lock.lock();
        try {
            V existing = segment.map.get(key);
            if (existing != null) {
                hits.increment();
                return existing;
            }
            misses.increment();
            V loaded = loader.apply(key);
            if (loaded != null) {
                segment.map.put(key, loaded);
            }
            return loaded;
        } finally {
            segment.lock.unlock();
        }
    }

    /** Removes the entry and returns its value, or {@code null} if there was none. */
    public V remove(K key) {
        Objects.requireNonNull(key, "key");
        return segmentFor(key).remove(key);
    }

    /** Number of entries. Exact when no other thread is writing; otherwise a close estimate. */
    public int size() {
        int size = 0;
        for (Segment<K, V> s : segments) {
            size += s.size();
        }
        return size;
    }

    public int capacity() {
        return capacity;
    }

    public void clear() {
        for (Segment<K, V> s : segments) {
            s.clear();
        }
    }

    public CacheStats stats() {
        return new CacheStats(hits.sum(), misses.sum(), evictions.sum(), size(), capacity);
    }

    int segmentCount() {
        return segments.length;
    }

    private Segment<K, V> segmentFor(K key) {
        int h = key.hashCode();
        h ^= (h >>> 16); // mix high bits into low bits, like HashMap
        return segments[h & mask];
    }

    private static int nextPowerOfTwo(int n) {
        int highest = Integer.highestOneBit(n);
        return highest == n ? n : Math.min(highest << 1, 1 << 16);
    }

    /** One stripe of the cache: an access-ordered map and the lock that guards it. */
    private static final class Segment<K, V> {
        final ReentrantLock lock = new ReentrantLock();
        final LinkedHashMap<K, V> map;

        Segment(int capacity, LongAdder evictions) {
            // accessOrder = true: get() moves an entry to the end, so the eldest is the LRU one.
            this.map = new LinkedHashMap<>(16, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
                    if (size() > capacity) {
                        evictions.increment();
                        return true;
                    }
                    return false;
                }
            };
        }

        V get(K key) {
            lock.lock();
            try {
                return map.get(key);
            } finally {
                lock.unlock();
            }
        }

        void put(K key, V value) {
            lock.lock();
            try {
                map.put(key, value);
            } finally {
                lock.unlock();
            }
        }

        V remove(K key) {
            lock.lock();
            try {
                return map.remove(key);
            } finally {
                lock.unlock();
            }
        }

        int size() {
            lock.lock();
            try {
                return map.size();
            } finally {
                lock.unlock();
            }
        }

        void clear() {
            lock.lock();
            try {
                map.clear();
            } finally {
                lock.unlock();
            }
        }
    }
}
