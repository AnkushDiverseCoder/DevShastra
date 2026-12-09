package dev.devshastra.catalog;

/**
 * Small read models used by the repository queries below. Kept together because they are
 * plain data carriers shared by several services.
 */
public final class Repositories {

    private Repositories() {
    }

    /** Count of something per id (for example topics per section). */
    public record IdCount(Long id, long count) {
    }

    /** Count of questions per topic and level. */
    public record LevelCount(Long topicId, Level level, long count) {
    }

    /** A topic identified by its slugs, with its title. */
    public record TopicRef(String sectionSlug, String slug, String title) {

        public String key() {
            return sectionSlug + "/" + slug;
        }
    }

    /** Size and hash of a project's code, without loading the ZIP itself. */
    public record CodeInfo(Long projectId, long sizeBytes, String sha256) {
    }
}
