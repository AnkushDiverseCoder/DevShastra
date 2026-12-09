package dev.devshastra.catalog;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EntryRepository extends JpaRepository<Entry, Long> {

    Optional<Entry> findByKindAndSlug(EntryKind kind, String slug);

    boolean existsByKindAndSlug(EntryKind kind, String slug);

    List<Entry> findByKindOrderByTitleAsc(EntryKind kind);

    List<Entry> findAllByOrderByKindAscTitleAsc();

    List<Entry> findByKindAndStatusInOrderByTitleAsc(EntryKind kind, Collection<ContentStatus> statuses);

    List<Entry> findByStatusInOrderByKindAscTitleAsc(Collection<ContentStatus> statuses);

    List<Entry> findBySectionSlugAndStatusInOrderByKindAscTitleAsc(String sectionSlug,
            Collection<ContentStatus> statuses);

    long countByStatus(ContentStatus status);

    /** Entries that list the topic ("section/topic") as related. Uses the GIN index. */
    @Query(value = """
            select * from entry
            where related_topics @> array[cast(:topicKey as text)] and status in (:statuses)
            order by kind, title""", nativeQuery = true)
    List<Entry> findRelatedToTopic(@Param("topicKey") String topicKey, @Param("statuses") Collection<String> statuses);
}
