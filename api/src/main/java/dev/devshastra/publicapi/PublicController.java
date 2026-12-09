package dev.devshastra.publicapi;

import java.util.List;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.devshastra.publicapi.PublicDtos.EntryDetail;
import dev.devshastra.publicapi.PublicDtos.LibraryKind;
import dev.devshastra.publicapi.PublicDtos.LibraryList;
import dev.devshastra.publicapi.PublicDtos.PrerequisiteMap;
import dev.devshastra.publicapi.PublicDtos.TrickyQuestion;
import dev.devshastra.publicapi.PublicDtos.Cheatsheet;
import dev.devshastra.publicapi.PublicDtos.ProjectDetail;
import dev.devshastra.publicapi.PublicDtos.ProjectSummary;
import dev.devshastra.publicapi.PublicDtos.QuestionDto;
import dev.devshastra.publicapi.PublicDtos.SearchHit;
import dev.devshastra.publicapi.PublicDtos.SectionDetail;
import dev.devshastra.publicapi.PublicDtos.SectionSummary;
import dev.devshastra.publicapi.PublicDtos.Sitemap;
import dev.devshastra.publicapi.PublicDtos.TopicDetail;

/** Public, read-only content API. The web app caches these responses, so they are rarely hit. */
@RestController
@RequestMapping("/api")
public class PublicController {

    private final CatalogService catalog;
    private final SearchService search;

    public PublicController(CatalogService catalog, SearchService search) {
        this.catalog = catalog;
        this.search = search;
    }

    @GetMapping("/sections")
    List<SectionSummary> sections() {
        return catalog.listSections();
    }

    @GetMapping("/sections/{slug}")
    SectionDetail section(@PathVariable String slug) {
        return catalog.getSection(slug);
    }

    @GetMapping("/topics/{section}/{topic}")
    TopicDetail topic(@PathVariable String section, @PathVariable String topic) {
        return catalog.getTopic(section, topic);
    }

    @GetMapping("/topics/{section}/{topic}/cheatsheet")
    Cheatsheet cheatsheet(@PathVariable String section, @PathVariable String topic) {
        return catalog.getCheatsheet(section, topic);
    }

    @GetMapping("/topics/{section}/{topic}/questions")
    List<QuestionDto> questions(@PathVariable String section, @PathVariable String topic) {
        return catalog.getQuestions(section, topic);
    }

    @GetMapping("/projects")
    List<ProjectSummary> projects() {
        return catalog.listProjects();
    }

    @GetMapping("/projects/{slug}")
    ProjectDetail project(@PathVariable String slug) {
        return catalog.getProject(slug);
    }

    @GetMapping("/library")
    List<LibraryKind> libraryKinds() {
        return catalog.libraryKinds();
    }

    @GetMapping("/library/{kind}")
    LibraryList library(@PathVariable String kind) {
        return catalog.library(kind);
    }

    @GetMapping("/library/{kind}/{slug}")
    EntryDetail entry(@PathVariable String kind, @PathVariable String slug) {
        return catalog.entry(kind, slug);
    }

    @GetMapping("/tricky-code")
    List<TrickyQuestion> trickyCode() {
        return catalog.trickyCode();
    }

    @GetMapping("/map")
    PrerequisiteMap prerequisiteMap() {
        return catalog.prerequisiteMap();
    }

    @GetMapping("/sitemap")
    Sitemap sitemap() {
        return catalog.sitemap();
    }

    @GetMapping("/search")
    ResponseEntity<List<SearchHit>> search(@RequestParam("q") String query,
            @RequestParam(defaultValue = "20") int limit) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(search.search(query, limit));
    }
}
