package com.example.app.note;

import java.time.Instant;
import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Request and response shapes. Entities never leave the service layer. */
public final class NoteDtos {

    private NoteDtos() {
    }

    public record CreateNote(
            @NotBlank @Size(max = 200) String title,
            @Size(max = 10_000) String body) {
    }

    public record NoteView(long id, String title, String body, Instant createdAt, Instant updatedAt) {

        static NoteView of(Note n) {
            return new NoteView(n.getId(), n.getTitle(), n.getBody(), n.getCreatedAt(), n.getUpdatedAt());
        }
    }

    /** nextCursor is null on the last page; pass it back as ?cursor= to get the next one. */
    public record NotePage(List<NoteView> items, Long nextCursor) {
    }
}
