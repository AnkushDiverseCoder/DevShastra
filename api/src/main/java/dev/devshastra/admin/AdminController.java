package dev.devshastra.admin;

import java.io.IOException;
import java.time.LocalDate;
import java.util.List;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import dev.devshastra.admin.AdminDtos.AdminEntry;
import dev.devshastra.admin.AdminDtos.AdminEntrySummary;
import dev.devshastra.admin.AdminDtos.EntryForm;
import dev.devshastra.admin.AdminDtos.AdminProject;
import dev.devshastra.admin.AdminDtos.AdminQuestion;
import dev.devshastra.admin.AdminDtos.AdminSection;
import dev.devshastra.admin.AdminDtos.AdminTopic;
import dev.devshastra.admin.AdminDtos.AdminTopicSummary;
import dev.devshastra.admin.AdminDtos.Overview;
import dev.devshastra.admin.AdminDtos.ProjectForm;
import dev.devshastra.admin.AdminDtos.QuestionForm;
import dev.devshastra.admin.AdminDtos.SectionForm;
import dev.devshastra.admin.AdminDtos.StatusForm;
import dev.devshastra.admin.AdminDtos.TopicForm;
import dev.devshastra.cache.ContentChanged;
import dev.devshastra.common.ApiExceptions.BadRequest;
import dev.devshastra.content.ContentExporter;
import dev.devshastra.content.ContentImporter;
import dev.devshastra.content.ContentImporter.ImportReport;
import jakarta.validation.Valid;

/** The admin console's API. Every route here requires an admin JWT (see SecurityConfig). */
@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AdminService admin;
    private final ContentImporter importer;
    private final ContentExporter exporter;
    private final ApplicationEventPublisher events;

    public AdminController(AdminService admin, ContentImporter importer, ContentExporter exporter,
            ApplicationEventPublisher events) {
        this.admin = admin;
        this.importer = importer;
        this.exporter = exporter;
        this.events = events;
    }

    @GetMapping("/overview")
    Overview overview() {
        return admin.overview();
    }

    // ---- Sections ----

    @GetMapping("/sections")
    List<AdminSection> sections() {
        return admin.listSections();
    }

    @PostMapping("/sections")
    @ResponseStatus(HttpStatus.CREATED)
    AdminSection createSection(@Valid @RequestBody SectionForm form) {
        return admin.createSection(form);
    }

    @PutMapping("/sections/{id}")
    AdminSection updateSection(@PathVariable Long id, @Valid @RequestBody SectionForm form) {
        return admin.updateSection(id, form);
    }

    @DeleteMapping("/sections/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteSection(@PathVariable Long id) {
        admin.deleteSection(id);
    }

    // ---- Topics ----

    @GetMapping("/sections/{sectionId}/topics")
    List<AdminTopicSummary> topics(@PathVariable Long sectionId) {
        return admin.listTopics(sectionId);
    }

    @PostMapping("/sections/{sectionId}/topics")
    @ResponseStatus(HttpStatus.CREATED)
    AdminTopic createTopic(@PathVariable Long sectionId, @Valid @RequestBody TopicForm form) {
        return admin.createTopic(sectionId, form);
    }

    @GetMapping("/topics/{id}")
    AdminTopic topic(@PathVariable Long id) {
        return admin.getTopic(id);
    }

    @PutMapping("/topics/{id}")
    AdminTopic updateTopic(@PathVariable Long id, @Valid @RequestBody TopicForm form) {
        return admin.updateTopic(id, form);
    }

    @PostMapping("/topics/{id}/status")
    AdminTopic topicStatus(@PathVariable Long id, @Valid @RequestBody StatusForm form) {
        return admin.setTopicStatus(id, form.status());
    }

    @DeleteMapping("/topics/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteTopic(@PathVariable Long id) {
        admin.deleteTopic(id);
    }

    // ---- Questions ----

    @GetMapping("/topics/{topicId}/questions")
    List<AdminQuestion> questions(@PathVariable Long topicId) {
        return admin.listQuestions(topicId);
    }

    @PostMapping("/topics/{topicId}/questions")
    @ResponseStatus(HttpStatus.CREATED)
    AdminQuestion createQuestion(@PathVariable Long topicId, @Valid @RequestBody QuestionForm form) {
        return admin.createQuestion(topicId, form);
    }

    @PutMapping("/questions/{id}")
    AdminQuestion updateQuestion(@PathVariable Long id, @Valid @RequestBody QuestionForm form) {
        return admin.updateQuestion(id, form);
    }

    @DeleteMapping("/questions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteQuestion(@PathVariable Long id) {
        admin.deleteQuestion(id);
    }

    // ---- Projects ----

    @GetMapping("/projects")
    List<AdminProject> projects() {
        return admin.listProjects();
    }

    @PostMapping("/projects")
    @ResponseStatus(HttpStatus.CREATED)
    AdminProject createProject(@Valid @RequestBody ProjectForm form) {
        return admin.createProject(form);
    }

    @GetMapping("/projects/{id}")
    AdminProject project(@PathVariable Long id) {
        return admin.getProject(id);
    }

    @PutMapping("/projects/{id}")
    AdminProject updateProject(@PathVariable Long id, @Valid @RequestBody ProjectForm form) {
        return admin.updateProject(id, form);
    }

    @PostMapping("/projects/{id}/status")
    AdminProject projectStatus(@PathVariable Long id, @Valid @RequestBody StatusForm form) {
        return admin.setProjectStatus(id, form.status());
    }

    @PutMapping(path = "/projects/{id}/code", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    AdminProject uploadCode(@PathVariable Long id, @RequestParam("file") MultipartFile file) throws IOException {
        if (file.isEmpty()) {
            throw new BadRequest("Choose a ZIP file to upload.");
        }
        return admin.uploadProjectCode(id, file.getInputStream());
    }

    @DeleteMapping("/projects/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteProject(@PathVariable Long id) {
        admin.deleteProject(id);
    }

    // ---- Library entries ----

    @GetMapping("/entries")
    List<AdminEntrySummary> entries(@RequestParam(required = false) String kind) {
        return admin.listEntries(kind);
    }

    @PostMapping("/entries")
    @ResponseStatus(HttpStatus.CREATED)
    AdminEntry createEntry(@Valid @RequestBody EntryForm form) {
        return admin.createEntry(form);
    }

    @GetMapping("/entries/{id}")
    AdminEntry entry(@PathVariable Long id) {
        return admin.getEntry(id);
    }

    @PutMapping("/entries/{id}")
    AdminEntry updateEntry(@PathVariable Long id, @Valid @RequestBody EntryForm form) {
        return admin.updateEntry(id, form);
    }

    @PostMapping("/entries/{id}/status")
    AdminEntry entryStatus(@PathVariable Long id, @Valid @RequestBody StatusForm form) {
        return admin.setEntryStatus(id, form.status());
    }

    @DeleteMapping("/entries/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteEntry(@PathVariable Long id) {
        admin.deleteEntry(id);
    }

    // ---- Whole-site tools ----

    /** Replaces ALL content with the repository's content folder. Needs confirm=REPLACE. */
    @PostMapping("/content/import")
    ImportReport importContent(@RequestParam(defaultValue = "") String confirm) {
        if (!"REPLACE".equals(confirm)) {
            throw new BadRequest("This replaces all content. Send confirm=REPLACE to continue.");
        }
        return importer.replaceAllFromFolder();
    }

    @GetMapping("/content/export")
    ResponseEntity<StreamingResponseBody> exportContent() {
        String name = "devshastra-content-" + LocalDate.now() + ".zip";
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name).build().toString())
                .contentType(MediaType.parseMediaType("application/zip"))
                .body(exporter::writeZip);
    }

    /** Rebuilds every page in the web cache (for example after deploying a new web version). */
    @PostMapping("/cache/refresh")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void refreshCache() {
        events.publishEvent(ContentChanged.everything());
    }
}
