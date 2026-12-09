package dev.devshastra.catalog;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** The downloadable ZIP of a project's source code. Loaded only when downloading or exporting. */
@Entity
@Table(name = "project_code")
public class ProjectCode {

    @Id
    @Column(name = "project_id")
    private Long projectId;

    @Column(nullable = false)
    private byte[] zip;

    @Column(name = "size_bytes", nullable = false)
    private long sizeBytes;

    @Column(nullable = false)
    private String sha256;

    @Column(name = "uploaded_at", nullable = false)
    private Instant uploadedAt;

    protected ProjectCode() {
    }

    public ProjectCode(Long projectId, byte[] zip, String sha256) {
        this.projectId = projectId;
        replace(zip, sha256);
    }

    public void replace(byte[] zip, String sha256) {
        this.zip = zip;
        this.sizeBytes = zip.length;
        this.sha256 = sha256;
        this.uploadedAt = Instant.now();
    }

    public Long getProjectId() { return projectId; }
    public byte[] getZip() { return zip; }
    public long getSizeBytes() { return sizeBytes; }
    public String getSha256() { return sha256; }
    public Instant getUploadedAt() { return uploadedAt; }
}
