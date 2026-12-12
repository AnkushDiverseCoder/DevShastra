package dev.devshastra.learn;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.devshastra.common.ApiExceptions;
import dev.devshastra.learn.TrackDtos.IndexEntry;
import dev.devshastra.learn.TrackDtos.ItemWithLocation;
import dev.devshastra.learn.TrackDtos.LessonDetail;
import dev.devshastra.learn.TrackDtos.MistakesPage;
import dev.devshastra.learn.TrackDtos.PracticeSetDetail;
import dev.devshastra.learn.TrackDtos.TestInput;
import dev.devshastra.learn.TrackDtos.TrackDetail;
import dev.devshastra.learn.TrackDtos.TrackSummary;

/** Public, read-only portal content. The web app caches these responses. */
@RestController
@RequestMapping("/api")
public class TrackController {

    private final TrackStore store;
    private final SubmitRateLimiter submitLimiter;
    private final Checkpoints checkpoints;

    public TrackController(TrackStore store, SubmitRateLimiter submitLimiter, Checkpoints checkpoints) {
        this.store = store;
        this.submitLimiter = submitLimiter;
        this.checkpoints = checkpoints;
    }

    @GetMapping("/tracks")
    List<TrackSummary> tracks() {
        return store.listTracks();
    }

    @GetMapping("/tracks/{track}")
    TrackDetail track(@PathVariable String track) {
        return store.getTrack(track);
    }

    @GetMapping("/tracks/{track}/{level}/lessons/{slug}")
    LessonDetail lesson(@PathVariable String track, @PathVariable String level, @PathVariable String slug) {
        return store.getLesson(track, level, slug);
    }

    @GetMapping("/tracks/{track}/{level}/mistakes")
    MistakesPage mistakes(@PathVariable String track, @PathVariable String level) {
        return store.getMistakes(track, level);
    }

    @GetMapping("/tracks/{track}/{level}/practice/{slug}")
    PracticeSetDetail set(@PathVariable String track, @PathVariable String level, @PathVariable String slug) {
        return store.getSet(track, level, slug);
    }

    @GetMapping("/tracks/{track}/{level}/problems/{slug}")
    Problem problem(@PathVariable String track, @PathVariable String level, @PathVariable String slug) {
        return store.getProblem(track, level, slug);
    }

    /** Every test input (examples first), fetched when the learner submits. Expected outputs stay on the server. */
    @GetMapping("/tracks/{track}/{level}/problems/{slug}/tests")
    ResponseEntity<List<TestInput>> tests(@PathVariable String track, @PathVariable String level,
            @PathVariable String slug) {
        Problem p = store.getProblem(track, level, slug);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(store.testInputs(p.key()));
    }

    public record CheckRequest(List<ProblemGrading.RunResult> results) {
    }

    /** Grades a guest's run. Nothing is stored; signed-in learners use POST /api/me/submissions. */
    @PostMapping("/tracks/{track}/{level}/problems/{slug}/check")
    ProblemGrading.Result check(@PathVariable String track, @PathVariable String level, @PathVariable String slug,
            @RequestBody CheckRequest body, HttpServletRequest http) {
        submitLimiter.acquire("ip:" + http.getRemoteAddr());
        Problem p = store.getProblem(track, level, slug);
        return ProblemGrading.grade(store.testsWithExpected(p.key()), body.results());
    }

    /** The local runner for Java and C++ (code problems only): see LocalRunnerPack. */
    @GetMapping("/tracks/{track}/{level}/problems/{slug}/local-runner.zip")
    ResponseEntity<byte[]> localRunner(@PathVariable String track, @PathVariable String level,
            @PathVariable String slug) {
        Problem p = store.getProblem(track, level, slug);
        if (!Problem.CODE.equals(p.kind())) {
            throw new ApiExceptions.NotFound("Only code problems have a local runner.");
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("application/zip"))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(LocalRunnerPack.fileName(p)).build().toString())
                .cacheControl(CacheControl.noStore())
                .body(LocalRunnerPack.build(p, store.testInputs(p.key())));
    }

    /** Reference solutions. The site shows them after a first submission; they are not a secret. */
    @GetMapping("/tracks/{track}/{level}/problems/{slug}/solutions")
    ResponseEntity<Map<String, String>> solutions(@PathVariable String track, @PathVariable String level,
            @PathVariable String slug) {
        Problem p = store.getProblem(track, level, slug);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(store.solutions(p.key()));
    }

    /** The checkpoint's questions without answers. Public, so the page can be prerendered. */
    @GetMapping("/tracks/{track}/{level}/checkpoint")
    Checkpoints.View checkpoint(@PathVariable String track, @PathVariable String level) {
        return checkpoints.view(track, level);
    }

    /** Grades a guest's checkpoint without storing it. Signed-in learners use POST /api/me/checkpoints. */
    @PostMapping("/tracks/{track}/{level}/checkpoint/grade")
    Checkpoints.Result gradeCheckpoint(@PathVariable String track, @PathVariable String level,
            @RequestBody tools.jackson.databind.JsonNode body, HttpServletRequest http) {
        submitLimiter.acquire("ip:" + http.getRemoteAddr());
        return checkpoints.grade(track, level, body.get("answers"));
    }

    @GetMapping("/learn/targets")
    List<TrackStore.TargetView> targets() {
        return store.targets();
    }

    @GetMapping("/learn/index")
    List<IndexEntry> index() {
        return store.index();
    }

    /** Items by id (comma-separated, at most 200), used by guests to show their mistake notebook. */
    @GetMapping("/practice/items")
    List<ItemWithLocation> items(@RequestParam String keys) {
        Set<String> set = new LinkedHashSet<>(Arrays.stream(keys.split(",")).map(String::strip)
                .filter(k -> !k.isEmpty()).toList());
        if (set.size() > 200) {
            throw new ApiExceptions.BadRequest("Ask for at most 200 items at a time.");
        }
        return store.findItems(set);
    }
}
