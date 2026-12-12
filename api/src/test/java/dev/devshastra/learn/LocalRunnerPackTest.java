package dev.devshastra.learn;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

import org.junit.jupiter.api.Test;

import dev.devshastra.learn.TrackDtos.TestInput;

class LocalRunnerPackTest {

    private static Map<String, String> unzip(byte[] zip) throws IOException {
        Map<String, String> files = new LinkedHashMap<>();
        try (ZipInputStream in = new ZipInputStream(new ByteArrayInputStream(zip), StandardCharsets.UTF_8)) {
            for (ZipEntry e; (e = in.getNextEntry()) != null;) {
                files.put(e.getName(), new String(in.readAllBytes(), StandardCharsets.UTF_8));
            }
        }
        return files;
    }

    @Test
    void packsTheRunnerEveryInputAndOnlyTheExamplesExpectedOutputs() throws IOException {
        Problem p = new Problem("dsa/basic/doubler", "dsa", "basic", "doubler", 1, "Doubler", "s", "easy",
                "verified", List.of(), "Print 2n.", "n", "2n", List.of(), List.of(new Problem.Example(1, "2\n", "4", "")),
                List.of("h1", "h2", "h3"), "a", new Problem.Complexity("O(1)", "O(1)"), 1500,
                List.of(new TrackDtos.Doc("d", "https://docs.python.org/3/")), 2, Problem.CODE,
                Problem.LANGUAGES.get(Problem.CODE), null, null, null);
        Map<String, String> files = unzip(LocalRunnerPack.build(p,
                List.of(new TestInput(1, "2\n", true), new TestInput(2, "5\n", false))));

        assertThat(files).containsOnlyKeys("devshastra-doubler/README.md", "devshastra-doubler/run.sh",
                "devshastra-doubler/Main.java", "devshastra-doubler/solution.cpp", "devshastra-doubler/tests/01.in",
                "devshastra-doubler/tests/02.in", "devshastra-doubler/tests/01.out");
        assertThat(files.get("devshastra-doubler/tests/02.in")).isEqualTo("5\n");
        assertThat(files.get("devshastra-doubler/tests/01.out")).isEqualTo("4\n");
        String run = files.get("devshastra-doubler/run.sh");
        assertThat(run).contains("PROBLEM=\"dsa/basic/doubler\"").contains("LIMIT_MS=1500").doesNotContain("{{");
        assertThat(files.get("devshastra-doubler/README.md")).startsWith("# Doubler").contains("1500 ms per test (3000 ms for Java");
        assertThat(LocalRunnerPack.fileName(p)).isEqualTo("devshastra-doubler.zip");
    }
}
