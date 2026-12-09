package dev.devshastra.catalog;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

@Entity
@Table(name = "section")
public class Section {

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "section_seq")
    @SequenceGenerator(name = "section_seq", sequenceName = "section_seq", allocationSize = 50)
    private Long id;

    @Column(nullable = false, unique = true)
    private String slug;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false)
    private String tagline = "";

    @Column(nullable = false)
    private String icon = "book";

    @Column(nullable = false)
    private int position;

    @Version
    private long version;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Section() {
    }

    public Section(String slug, String title, String tagline, String icon, int position) {
        this.slug = slug;
        this.title = title;
        this.tagline = tagline;
        this.icon = icon;
        this.position = position;
    }

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public String getSlug() { return slug; }
    public String getTitle() { return title; }
    public String getTagline() { return tagline; }
    public String getIcon() { return icon; }
    public int getPosition() { return position; }
    public long getVersion() { return version; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void update(String slug, String title, String tagline, String icon, int position) {
        this.slug = slug;
        this.title = title;
        this.tagline = tagline;
        this.icon = icon;
        this.position = position;
    }
}
