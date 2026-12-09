package com.example.app.note;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

import com.example.app.note.NoteDtos.CreateNote;

/** Runs against a real PostgreSQL in Docker. Skipped automatically where Docker is not available. */
@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
class NotesIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18-alpine");

    @Autowired
    NoteService service;

    @Test
    void createAndPageThroughNotes() {
        for (int i = 1; i <= 5; i++) {
            service.create(new CreateNote("Note " + i, "body"));
        }
        var first = service.list(null, 2);
        assertThat(first.items()).extracting(NoteDtos.NoteView::title).containsExactly("Note 5", "Note 4");
        var second = service.list(first.nextCursor(), 2);
        assertThat(second.items()).extracting(NoteDtos.NoteView::title).containsExactly("Note 3", "Note 2");
        var last = service.list(second.nextCursor(), 2);
        assertThat(last.items()).hasSize(1);
        assertThat(last.nextCursor()).isNull();
    }
}
