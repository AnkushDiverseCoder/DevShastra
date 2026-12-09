package dev.devshastra.cache;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;

class ConcurrentLruCacheTest {

    @Test
    void evictsLeastRecentlyUsedEntry() {
        // One segment, so eviction order is exact LRU.
        var cache = new ConcurrentLruCache<String, Integer>(3, 1);
        cache.put("a", 1);
        cache.put("b", 2);
        cache.put("c", 3);
        cache.get("a");          // a is now most recently used
        cache.put("d", 4);       // evicts b

        assertNull(cache.get("b"));
        assertEquals(1, cache.get("a"));
        assertEquals(3, cache.get("c"));
        assertEquals(4, cache.get("d"));
        assertEquals(1, cache.stats().evictions());
    }

    @Test
    void neverExceedsCapacity() {
        var cache = new ConcurrentLruCache<Integer, Integer>(1_000, 16);
        for (int i = 0; i < 100_000; i++) {
            cache.put(i, i);
        }
        assertEquals(1_000, cache.size());
        assertEquals(99_000, cache.stats().evictions());
    }

    @Test
    void segmentCountNeverLeavesASegmentEmpty() {
        var cache = new ConcurrentLruCache<Integer, Integer>(5, 64);
        assertTrue(cache.segmentCount() <= 4);
        for (int i = 0; i < 1_000; i++) {
            cache.put(i, i);
        }
        assertTrue(cache.size() <= 5);
    }

    @Test
    void computeIfAbsentLoadsOnceAndCountsHits() {
        var cache = new ConcurrentLruCache<String, String>(10);
        var loads = new AtomicInteger();

        String first = cache.computeIfAbsent("k", k -> "v" + loads.incrementAndGet());
        String second = cache.computeIfAbsent("k", k -> "v" + loads.incrementAndGet());

        assertEquals("v1", first);
        assertEquals("v1", second);
        assertEquals(1, loads.get());
        assertEquals(1, cache.stats().hits());
        assertEquals(1, cache.stats().misses());
    }

    @Test
    void computeIfAbsentDoesNotCacheNullOrFailures() {
        var cache = new ConcurrentLruCache<String, String>(10);
        assertNull(cache.computeIfAbsent("k", k -> null));
        assertThrows(IllegalStateException.class,
                () -> cache.computeIfAbsent("k", k -> { throw new IllegalStateException("boom"); }));
        assertEquals(0, cache.size());
    }

    @Test
    void rejectsNullsAndBadArguments() {
        var cache = new ConcurrentLruCache<String, String>(10);
        assertThrows(NullPointerException.class, () -> cache.put(null, "v"));
        assertThrows(NullPointerException.class, () -> cache.put("k", null));
        assertThrows(IllegalArgumentException.class, () -> new ConcurrentLruCache<String, String>(0));
    }

    @Test
    void concurrentLoadersRunOncePerKey() throws Exception {
        var cache = new ConcurrentLruCache<Integer, Integer>(100);
        var loads = new AtomicInteger();
        int threads = 32;
        var start = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(threads)) {
            for (int t = 0; t < threads; t++) {
                pool.submit(() -> {
                    start.await();
                    return cache.computeIfAbsent(42, k -> {
                        loads.incrementAndGet();
                        return k * 2;
                    });
                });
            }
            start.countDown();
        }
        assertEquals(1, loads.get());
        assertEquals(84, cache.get(42));
    }

    @Test
    void staysConsistentUnderHeavyConcurrentLoad() throws Exception {
        int capacity = 10_000;
        var cache = new ConcurrentLruCache<Integer, Integer>(capacity);
        int threads = Math.max(8, Runtime.getRuntime().availableProcessors() * 2);
        int opsPerThread = 250_000;
        var start = new CountDownLatch(1);

        long begin;
        try (ExecutorService pool = Executors.newFixedThreadPool(threads)) {
            for (int t = 0; t < threads; t++) {
                pool.submit(() -> {
                    start.await();
                    ThreadLocalRandom random = ThreadLocalRandom.current();
                    for (int i = 0; i < opsPerThread; i++) {
                        int key = random.nextInt(capacity * 2);
                        if (random.nextInt(4) == 0) {
                            cache.put(key, key);
                        } else {
                            Integer value = cache.get(key);
                            if (value != null && value != key) {
                                throw new AssertionError("wrong value for key " + key);
                            }
                        }
                    }
                    return null;
                });
            }
            begin = System.nanoTime();
            start.countDown();
            pool.shutdown();
            assertTrue(pool.awaitTermination(2, TimeUnit.MINUTES));
        }
        double seconds = (System.nanoTime() - begin) / 1e9;
        long ops = (long) threads * opsPerThread;

        assertTrue(cache.size() <= capacity);
        CacheStats stats = cache.stats();
        assertTrue(stats.hits() > 0 && stats.misses() > 0);
        System.out.printf("%,d ops on %d threads in %.2fs = %,.0f ops/s; %s%n",
                ops, threads, seconds, ops / seconds, stats);
    }
}
