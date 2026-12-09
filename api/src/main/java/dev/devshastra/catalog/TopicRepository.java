package dev.devshastra.catalog;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import dev.devshastra.catalog.Repositories.IdCount;
import dev.devshastra.catalog.Repositories.TopicRef;

public interface TopicRepository extends JpaRepository<Topic, Long> {

    @Query("select t from Topic t join fetch t.section s where s.slug = :section and t.slug = :topic")
    Optional<Topic> findBySlugs(@Param("section") String sectionSlug, @Param("topic") String topicSlug);

    @Query("select t from Topic t join fetch t.section where t.id = :id")
    Optional<Topic> findWithSection(@Param("id") Long id);

    List<Topic> findBySectionIdOrderByPositionAsc(Long sectionId);

    List<Topic> findBySectionIdAndStatusInOrderByPositionAsc(Long sectionId, Collection<ContentStatus> statuses);

    @Query("select t from Topic t join fetch t.section s order by s.position, t.position")
    List<Topic> findAllOrdered();

    @Query("""
            select new dev.devshastra.catalog.Repositories$IdCount(t.section.id, count(t))
            from Topic t where t.status in :statuses group by t.section.id""")
    List<IdCount> countPerSection(@Param("statuses") Collection<ContentStatus> statuses);

    @Query("""
            select new dev.devshastra.catalog.Repositories$TopicRef(s.slug, t.slug, t.title)
            from Topic t join t.section s
            where t.status in :statuses
            order by s.position, t.position""")
    List<TopicRef> findRefs(@Param("statuses") Collection<ContentStatus> statuses);
}
