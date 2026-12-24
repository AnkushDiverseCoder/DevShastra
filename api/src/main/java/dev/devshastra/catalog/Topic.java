package dev.devshastra.catalog;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

@Entity
@Table(name = "topic")
public class Topic {

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "topic_seq")
    @SequenceGenerator(name = "topic_seq", sequenceName = "topic_seq", allocationSize = 50)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "section_id", nullable = false)
    private Section section;

    @Column(nullable = false)
    private String slug;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false)
    private String summary = "";

    @Column(nullable = false)
    private int position;

    @Column(name = "read_minutes", nullable = false)
    private int readMinutes = 10;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ContentStatus status = ContentStatus.PUBLISHED;

    @Column(name = "lesson_mdx", nullable = false)
    private String lessonMdx = "";

    @Column(name = "cheatsheet_mdx", nullable = false)
    private String cheatsheetMdx = "";

    /** References to other topics as "section-slug/topic-slug". */
    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(nullable = false)
    private List<String> prerequisites = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(nullable = false)
    private List<String> tags = new ArrayList<>();

    @ElementCollection
    @CollectionTable(name = "topic_doc", joinColumns = @JoinColumn(name = "topic_id"))
    @OrderColumn(name = "position")
    private List<DocLink> docs = new ArrayList<>();

    @Version
    private long version;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Topic() {
    }

    public Topic(Section section, String slug, String title, int position) {
        this.section = section;
        this.slug = slug;
        this.title = title;
        this.position = position;
    }

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    public String key() {
        return section.getSlug() + "/" + slug;
    }

    public Long getId() { return id; }
    public Section getSection() { return section; }
    public String getSlug() { return slug; }
    public String getTitle() { return title; }
    public String getSummary() { return summary; }
    public int getPosition() { return position; }
    public int getReadMinutes() { return readMinutes; }
    public ContentStatus getStatus() { return status; }
    public String getLessonMdx() { return lessonMdx; }
    public String getCheatsheetMdx() { return cheatsheetMdx; }
    public List<String> getPrerequisites() { return prerequisites; }
    public List<String> getTags() { return tags; }
    public List<DocLink> getDocs() { return docs; }
    public long getVersion() { return version; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setSection(Section section) { this.section = section; }
    public void setSlug(String slug) { this.slug = slug; }
    public void setTitle(String title) { this.title = title; }
    public void setSummary(String summary) { this.summary = summary; }
    public void setPosition(int position) { this.position = position; }
    public void setReadMinutes(int readMinutes) { this.readMinutes = readMinutes; }
    public void setStatus(ContentStatus status) { this.status = status; }
    public void setLessonMdx(String lessonMdx) { this.lessonMdx = lessonMdx; }
    public void setCheatsheetMdx(String cheatsheetMdx) { this.cheatsheetMdx = cheatsheetMdx; }

    public void setPrerequisites(List<String> prerequisites) {
        this.prerequisites = new ArrayList<>(prerequisites);
    }

    public void setTags(List<String> tags) {
        this.tags = new ArrayList<>(tags);
    }

    public void setDocs(List<DocLink> docs) {
        this.docs.clear();
        this.docs.addAll(docs);
    }
}
