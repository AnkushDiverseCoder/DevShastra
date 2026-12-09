package dev.devshastra.catalog;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import dev.devshastra.catalog.Repositories.CodeInfo;

public interface ProjectCodeRepository extends JpaRepository<ProjectCode, Long> {

    @Query("""
            select new dev.devshastra.catalog.Repositories$CodeInfo(c.projectId, c.sizeBytes, c.sha256)
            from ProjectCode c where c.projectId in :ids""")
    List<CodeInfo> findInfo(@Param("ids") Collection<Long> projectIds);
}
