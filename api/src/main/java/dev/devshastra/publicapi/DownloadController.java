package dev.devshastra.publicapi;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.devshastra.catalog.ProjectCode;
import dev.devshastra.catalog.ProjectCodeRepository;
import dev.devshastra.catalog.ProjectRepository;
import dev.devshastra.catalog.Question;
import dev.devshastra.catalog.QuestionRepository;
import dev.devshastra.catalog.Topic;
import dev.devshastra.common.ApiExceptions;

/** ZIP downloads: a project's full source code, or every code example in a topic. */
@RestController
@RequestMapping("/api/download")
public class DownloadController {

    /** Fenced code blocks in MDX: ```lang ... ``` */
    private static final Pattern FENCE = Pattern.compile("(?ms)^```([\\w+-]*)[^\\n]*\\n(.*?)^```\\s*$");

    private static final Map<String, String> EXTENSIONS = Map.ofEntries(
            Map.entry("java", "java"), Map.entry("js", "js"), Map.entry("javascript", "js"),
            Map.entry("ts", "ts"), Map.entry("typescript", "ts"), Map.entry("tsx", "tsx"), Map.entry("jsx", "jsx"),
            Map.entry("bash", "sh"), Map.entry("sh", "sh"), Map.entry("shell", "sh"), Map.entry("sql", "sql"),
            Map.entry("yaml", "yaml"), Map.entry("yml", "yaml"), Map.entry("json", "json"),
            Map.entry("xml", "xml"), Map.entry("properties", "properties"), Map.entry("dockerfile", "Dockerfile"),
            Map.entry("python", "py"), Map.entry("py", "py"), Map.entry("html", "html"), Map.entry("css", "css"),
            Map.entry("nginx", "conf"), Map.entry("kotlin", "kt"), Map.entry("hcl", "tf"),
            Map.entry("ini", "ini"));

    private final ProjectRepository projects;
    private final ProjectCodeRepository projectCode;
    private final QuestionRepository questions;
    private final CatalogService catalog;

    public DownloadController(ProjectRepository projects, ProjectCodeRepository projectCode,
            QuestionRepository questions, CatalogService catalog) {
        this.projects = projects;
        this.projectCode = projectCode;
        this.questions = questions;
        this.catalog = catalog;
    }

    @GetMapping("/project/{slug}")
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> project(@PathVariable String slug) {
        var project = projects.findBySlug(slug)
                .filter(p -> catalog.visibleStatuses().contains(p.getStatus()))
                .orElseThrow(() -> ApiExceptions.notFound("Project"));
        ProjectCode code = projectCode.findById(project.getId())
                .orElseThrow(() -> ApiExceptions.notFound("Project code"));
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, attachment(slug + ".zip"))
                .contentType(MediaType.parseMediaType("application/zip"))
                .eTag(code.getSha256())
                .cacheControl(CacheControl.noCache())
                .body(code.getZip());
    }

    @GetMapping("/topic/{section}/{topic}")
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> topic(@PathVariable String section, @PathVariable String topic)
            throws IOException {
        Topic t = catalog.visibleTopic(section, topic);
        List<Question> qs = questions.findByTopicIdOrderByPositionAsc(t.getId());
        Map<String, String> files = topicFiles(t, qs);
        if (files.size() <= 1) {
            throw ApiExceptions.notFound("Code for this topic");
        }
        byte[] zip = zip(section + "-" + topic, files);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, attachment(section + "-" + topic + "-code.zip"))
                .contentType(MediaType.parseMediaType("application/zip"))
                .eTag(t.getId() + "-" + t.getVersion())
                .cacheControl(CacheControl.noCache())
                .body(zip);
    }

    static Map<String, String> topicFiles(Topic topic, List<Question> qs) {
        Map<String, String> files = new LinkedHashMap<>();
        files.put("README.md", "# " + topic.getTitle() + "\n\nCode examples from DevShastra: "
                + topic.getSection().getTitle() + " › " + topic.getTitle() + ".\n");
        Matcher m = FENCE.matcher(topic.getLessonMdx());
        int n = 0;
        while (m.find()) {
            String lang = m.group(1).toLowerCase();
            if (lang.equals("mermaid") || lang.isBlank() || lang.equals("text")) {
                continue;
            }
            n++;
            files.put("lesson/%02d-example.%s".formatted(n, extension(lang)), m.group(2));
        }
        for (Question q : qs) {
            if (!q.getCode().isBlank()) {
                files.put("questions/%02d-%s.%s".formatted(q.getPosition(), q.getKey(), extension(q.getCodeLang())),
                        q.getCode());
            }
        }
        return files;
    }

    private static String extension(String lang) {
        return EXTENSIONS.getOrDefault(lang == null ? "" : lang.toLowerCase(), "txt");
    }

    private static byte[] zip(String root, Map<String, String> files) throws IOException {
        var buffer = new java.io.ByteArrayOutputStream();
        try (OutputStream out = buffer; ZipOutputStream zip = new ZipOutputStream(out)) {
            for (var file : files.entrySet()) {
                zip.putNextEntry(new ZipEntry(root + "/" + file.getKey()));
                zip.write(file.getValue().getBytes(StandardCharsets.UTF_8));
                zip.closeEntry();
            }
        }
        return buffer.toByteArray();
    }

    private static String attachment(String filename) {
        return ContentDisposition.attachment().filename(filename, StandardCharsets.UTF_8).build().toString();
    }
}
