package dev.devshastra.learn;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.devshastra.common.ApiExceptions;
import dev.devshastra.learn.TrackDtos.IndexEntry;
import dev.devshastra.learn.TrackDtos.ItemWithLocation;
import dev.devshastra.learn.TrackDtos.LessonDetail;
import dev.devshastra.learn.TrackDtos.MistakesPage;
import dev.devshastra.learn.TrackDtos.PracticeSetDetail;
import dev.devshastra.learn.TrackDtos.TrackDetail;
import dev.devshastra.learn.TrackDtos.TrackSummary;

/** Public, read-only portal content. The web app caches these responses. */
@RestController
@RequestMapping("/api")
public class TrackController {

    private final TrackStore store;

    public TrackController(TrackStore store) {
        this.store = store;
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
