package dev.devshastra.content;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

import dev.devshastra.common.ApiExceptions;

/**
 * Builds and checks project code ZIPs. Every stored ZIP has one root folder named after the
 * project, so it unpacks cleanly. Uploads are checked against zip-slip paths and zip bombs.
 */
public final class ProjectZips {

    static final int MAX_ENTRIES = 5_000;
    static final long MAX_TOTAL_BYTES = 100L * 1024 * 1024;
    static final long MAX_ENTRY_BYTES = 20L * 1024 * 1024;

    /** Folders and files that never belong in a code download. */
    private static final Set<String> JUNK = Set.of(".git", "node_modules", "target", "build", ".gradle", ".idea",
            ".next", "__MACOSX", ".DS_Store", "dist", "out", ".env");

    private ProjectZips() {
    }

    /** Zips a folder on disk, putting every file under {@code rootName/}. */
    public static byte[] fromDirectory(Path dir, String rootName) {
        Map<String, byte[]> files = new LinkedHashMap<>();
        try (Stream<Path> walk = Files.walk(dir)) {
            List<Path> paths = walk.filter(Files::isRegularFile).sorted().toList();
            for (Path file : paths) {
                Path rel = dir.relativize(file);
                if (isJunk(rel.toString().replace('\\', '/'))) {
                    continue;
                }
                files.put(rel.toString().replace('\\', '/'), Files.readAllBytes(file));
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return write(rootName, files);
    }

    /**
     * Checks an uploaded ZIP and repacks it under {@code rootName/}. A single top-level folder in
     * the upload (common when zipping a folder) is removed so the result never nests twice.
     */
    public static byte[] normalizeUpload(InputStream upload, String rootName) {
        Map<String, byte[]> files = read(upload);
        if (files.isEmpty()) {
            throw new ApiExceptions.BadRequest("The ZIP has no files.");
        }
        String commonRoot = commonRoot(files.keySet());
        Map<String, byte[]> stripped = new LinkedHashMap<>();
        files.forEach((name, bytes) -> stripped.put(commonRoot == null ? name : name.substring(commonRoot.length() + 1),
                bytes));
        return write(rootName, stripped);
    }

    /** Reads a stored ZIP back into files, without its root folder. */
    public static Map<String, byte[]> entriesWithoutRoot(byte[] zip) {
        Map<String, byte[]> files = read(new ByteArrayInputStream(zip));
        String root = commonRoot(files.keySet());
        Map<String, byte[]> out = new LinkedHashMap<>();
        files.forEach((name, bytes) -> out.put(root == null ? name : name.substring(root.length() + 1), bytes));
        return out;
    }

    public static String sha256(byte[] data) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static Map<String, byte[]> read(InputStream in) {
        Map<String, byte[]> files = new LinkedHashMap<>();
        long total = 0;
        try (ZipInputStream zip = new ZipInputStream(in)) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                if (entry.isDirectory()) {
                    continue;
                }
                String name = entry.getName().replace('\\', '/');
                if (!isSafe(name)) {
                    throw new ApiExceptions.BadRequest("Unsafe path in ZIP: " + name);
                }
                if (isJunk(name)) {
                    continue;
                }
                if (files.size() >= MAX_ENTRIES) {
                    throw new ApiExceptions.BadRequest("The ZIP has more than " + MAX_ENTRIES + " files.");
                }
                byte[] bytes = readLimited(zip, MAX_ENTRY_BYTES, name);
                total += bytes.length;
                if (total > MAX_TOTAL_BYTES) {
                    throw new ApiExceptions.BadRequest("The ZIP is larger than 100 MB when unpacked.");
                }
                files.put(name, bytes);
            }
        } catch (IOException e) {
            throw new ApiExceptions.BadRequest("Not a valid ZIP file.");
        }
        return files;
    }

    private static byte[] readLimited(InputStream in, long limit, String name) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        long count = 0;
        int n;
        while ((n = in.read(buffer)) != -1) {
            count += n;
            if (count > limit) {
                throw new ApiExceptions.BadRequest("File too large in ZIP: " + name);
            }
            out.write(buffer, 0, n);
        }
        return out.toByteArray();
    }

    private static byte[] write(String rootName, Map<String, byte[]> files) {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(buffer)) {
            for (var file : files.entrySet()) {
                zip.putNextEntry(new ZipEntry(rootName + "/" + file.getKey()));
                zip.write(file.getValue());
                zip.closeEntry();
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return buffer.toByteArray();
    }

    private static String commonRoot(Set<String> names) {
        String root = null;
        for (String name : names) {
            int slash = name.indexOf('/');
            if (slash < 0) {
                return null;
            }
            String first = name.substring(0, slash);
            if (root == null) {
                root = first;
            } else if (!root.equals(first)) {
                return null;
            }
        }
        return root;
    }

    private static boolean isSafe(String name) {
        if (name.isEmpty() || name.startsWith("/") || name.contains(":")) {
            return false;
        }
        for (String part : name.split("/")) {
            if (part.equals("..")) {
                return false;
            }
        }
        return true;
    }

    private static boolean isJunk(String name) {
        for (String part : name.split("/")) {
            if (JUNK.contains(part) || part.startsWith("._")) {
                return true;
            }
        }
        return false;
    }
}
