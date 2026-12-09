package dev.devshastra.catalog;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

/** A link to an official documentation page. */
@Embeddable
public class DocLink {

    @Column(nullable = false)
    private String title;

    @Column(nullable = false)
    private String url;

    protected DocLink() {
    }

    public DocLink(String title, String url) {
        this.title = title;
        this.url = url;
    }

    public String getTitle() { return title; }
    public String getUrl() { return url; }
}
