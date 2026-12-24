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
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

/** A library entry: comparison, error, under-the-hood diagram or system design breakdown. */
@Entity
@Table(name = "entry")
public class Entry {

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "entry_seq")
    @SequenceGenerator(name = "entry_seq", sequenceName = "entry_seq", allocationSize = 50)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private EntryKind kind;

    @Column(nullable = false)
    private String slug;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false)
    private String summary = "";

    /** Optional section this entry belongs to; it is then listed on that section's page. */
    @Column(name = "section_slug")
    private String sectionSlug;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ContentStatus status = ContentStatus.PUBLISHED;

    @Column(name = "body_mdx", nullable = false)
    private String bodyMdx = "";

    /** Topics as "section-slug/topic-slug"; the entry is linked from those topic pages. */
    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "related_topics", nullable = false)
    private List<String> relatedTopics = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(nullable = false)
    private List<String> tags = new ArrayList<>();

    @ElementCollection
    @CollectionTable(name = "entry_doc", joinColumns = @JoinColumn(name = "entry_id"))
    @OrderColumn(name = "position")
    private List<DocLink> docs = new ArrayList<>();

    @Version
    private long version;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Entry() {
    }

    public Entry(EntryKind kind, String slug, String title) {
        this.kind = kind;
        this.slug = slug;
        this.title = title;
    }

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    /** "errors/lazy-initialization-exception": the public URL path without the leading slash. */
    public String path() {
        return kind.path() + "/" + slug;
    }

    public Long getId() { return id; }
    public EntryKind getKind() { return kind; }
    public String getSlug() { return slug; }
    public String getTitle() { return title; }
    public String getSummary() { return summary; }
    public String getSectionSlug() { return sectionSlug; }
    public ContentStatus getStatus() { return status; }
    public String getBodyMdx() { return bodyMdx; }
    public List<String> getRelatedTopics() { return relatedTopics; }
    public List<String> getTags() { return tags; }
    public List<DocLink> getDocs() { return docs; }
    public long getVersion() { return version; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void setKind(EntryKind kind) { this.kind = kind; }
    public void setSlug(String slug) { this.slug = slug; }
    public void setTitle(String title) { this.title = title; }
    public void setSummary(String summary) { this.summary = summary; }
    public void setSectionSlug(String sectionSlug) { this.sectionSlug = sectionSlug; }
    public void setStatus(ContentStatus status) { this.status = status; }
    public void setBodyMdx(String bodyMdx) { this.bodyMdx = bodyMdx; }

    public void setRelatedTopics(List<String> relatedTopics) {
        this.relatedTopics = new ArrayList<>(relatedTopics);
    }

    public void setTags(List<String> tags) {
        this.tags = new ArrayList<>(tags);
    }

    public void setDocs(List<DocLink> docs) {
        this.docs.clear();
        this.docs.addAll(docs);
    }
}
