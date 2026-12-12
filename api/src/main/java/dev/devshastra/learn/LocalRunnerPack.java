package dev.devshastra.learn;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import dev.devshastra.learn.TrackDtos.TestInput;

/**
 * The zip a learner downloads to run Java or C++ on their own computer: README.md, run.sh (bash + perl), starter
 * Main.java and solution.cpp, every test input, and the expected output of the examples only. run.sh prints a result
 * line (code, statuses, times and output hashes) that the page submits like a browser run. Templates live in
 * resources/local-runner/.
 */
final class LocalRunnerPack {

    /** Java gets this many times the problem's limit, for the JVM's start-up. Keep in step with run.sh. */
    static final int JAVA_FACTOR = 2;

    private LocalRunnerPack() {
    }

    static String fileName(Problem p) {
        return "devshastra-" + p.slug() + ".zip";
    }

    static byte[] build(Problem p, List<TestInput> inputs) {
        String folder = "devshastra-" + p.slug() + "/";
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(bytes, StandardCharsets.UTF_8)) {
            put(zip, folder + "README.md", fill(template("README.md"), p));
            put(zip, folder + "run.sh", fill(template("run.sh"), p));
            put(zip, folder + "Main.java", template("Main.java"));
            put(zip, folder + "solution.cpp", template("solution.cpp"));
            for (TestInput t : inputs) {
                put(zip, folder + "tests/%02d.in".formatted(t.no()), t.input());
            }
            for (Problem.Example e : p.examples()) {
                put(zip, folder + "tests/%02d.out".formatted(e.test()), e.output() + "\n");
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return bytes.toByteArray();
    }

    private static String fill(String text, Problem p) {
        return text.replace("{{TITLE}}", p.title())
                .replace("{{KEY}}", p.key())
                .replace("{{TIME_MS}}", Integer.toString(p.timeMs()))
                .replace("{{JAVA_MS}}", Integer.toString(p.timeMs() * JAVA_FACTOR));
    }

    private static String template(String name) {
        try (InputStream in = LocalRunnerPack.class.getResourceAsStream("/local-runner/" + name)) {
            if (in == null) {
                throw new IllegalStateException("Missing local-runner template " + name);
            }
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static void put(ZipOutputStream zip, String name, String text) throws IOException {
        zip.putNextEntry(new ZipEntry(name));
        zip.write(text.getBytes(StandardCharsets.UTF_8));
        zip.closeEntry();
    }
}
