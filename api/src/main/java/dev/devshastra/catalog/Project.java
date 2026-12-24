package dev.devshastra.catalog;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

@Entity
@Table(name = "project")
public class Project {

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "project_seq")
    @SequenceGenerator(name = "project_seq", sequenceName = "project_seq", allocationSize = 50)
    private Long id;

    @Column(nullable = false, unique = true)
    private String slug;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false)
    private String summary = "";

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Level level = Level.HARD;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ContentStatus status = ContentStatus.PUBLISHED;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ProjectKind kind = ProjectKind.PROJECT;

    @Column(name = "section_slug")
    private String sectionSlug;

    /** Related topics as "section-slug/topic-slug". */
    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "related_topics", nullable = false)
    private List<String> relatedTopics = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(nullable = false)
    private List<String> tags = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(nullable = false)
    private List<String> stack = new ArrayList<>();

    @Column(name = "scale_target", nullable = false)
    private String scaleTarget = "";

    @Column(name = "readme_mdx", nullable = false)
    private String readmeMdx = "";

    @Version
    private long version;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Project() {
    }

    public Project(String slug, String title) {
        this.slug = slug;
        this.title = title;
    }

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public String getSlug() { return slug; }
    public String getTitle() { return title; }
    public String getSummary() { return summary; }
    public Level getLevel() { return level; }
    public ContentStatus getStatus() { return status; }
    public ProjectKind getKind() { return kind; }
    public String getSectionSlug() { return sectionSlug; }
    public List<String> getRelatedTopics() { return relatedTopics; }
    public List<String> getTags() { return tags; }
    public List<String> getStack() { return stack; }
    public String getScaleTarget() { return scaleTarget; }
    public String getReadmeMdx() { return readmeMdx; }
    public long getVersion() { return version; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setSlug(String slug) { this.slug = slug; }
    public void setTitle(String title) { this.title = title; }
    public void setSummary(String summary) { this.summary = summary; }
    public void setLevel(Level level) { this.level = level; }
    public void setStatus(ContentStatus status) { this.status = status; }
    public void setKind(ProjectKind kind) { this.kind = kind; }
    public void setSectionSlug(String sectionSlug) { this.sectionSlug = sectionSlug; }
    public void setScaleTarget(String scaleTarget) { this.scaleTarget = scaleTarget; }
    public void setReadmeMdx(String readmeMdx) { this.readmeMdx = readmeMdx; }

    public void setRelatedTopics(List<String> relatedTopics) {
        this.relatedTopics = new ArrayList<>(relatedTopics);
    }

    public void setTags(List<String> tags) {
        this.tags = new ArrayList<>(tags);
    }

    public void setStack(List<String> stack) {
        this.stack = new ArrayList<>(stack);
    }
}
