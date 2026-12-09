package dev.devshastra.catalog;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import dev.devshastra.catalog.Repositories.LevelCount;

public interface QuestionRepository extends JpaRepository<Question, Long> {

    /** Every question of one type in visible topics, in reading order (used for the tricky-code page). */
    @Query("""
            select q from Question q join fetch q.topic t join fetch t.section s
            where q.type = :type and t.status in :statuses
            order by s.position, t.position, q.position""")
    List<Question> findByTypeInTopics(@Param("type") QuestionType type,
            @Param("statuses") Collection<ContentStatus> statuses);


    List<Question> findByTopicIdOrderByPositionAsc(Long topicId);

    @Query("""
            select new dev.devshastra.catalog.Repositories$LevelCount(q.topic.id, q.level, count(q))
            from Question q where q.topic.section.id = :sectionId
            group by q.topic.id, q.level""")
    List<LevelCount> countBySection(@Param("sectionId") Long sectionId);

    @Query("""
            select new dev.devshastra.catalog.Repositories$LevelCount(q.topic.id, q.level, count(q))
            from Question q where q.topic.id = :topicId
            group by q.topic.id, q.level""")
    List<LevelCount> countByTopic(@Param("topicId") Long topicId);

    @Query("""
            select new dev.devshastra.catalog.Repositories$LevelCount(q.topic.id, q.level, count(q))
            from Question q group by q.topic.id, q.level""")
    List<LevelCount> countAll();

    @Query("select coalesce(max(q.position), 0) from Question q where q.topic.id = :topicId")
    int maxPosition(@Param("topicId") Long topicId);

    boolean existsByTopicIdAndKey(Long topicId, String key);
}
