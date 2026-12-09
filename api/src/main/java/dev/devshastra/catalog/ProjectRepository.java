package dev.devshastra.catalog;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProjectRepository extends JpaRepository<Project, Long> {

    Optional<Project> findBySlug(String slug);

    List<Project> findAllByOrderByTitleAsc();

    List<Project> findByStatusInOrderByTitleAsc(Collection<ContentStatus> statuses);

    /** Projects that list the given topic ("section/topic") as related. Uses the GIN index. */
    @Query(value = """
            select * from project
            where related_topics @> array[cast(:topicKey as text)] and status in (:statuses)
            order by title""", nativeQuery = true)
    List<Project> findRelatedToTopic(@Param("topicKey") String topicKey, @Param("statuses") Collection<String> statuses);
}
