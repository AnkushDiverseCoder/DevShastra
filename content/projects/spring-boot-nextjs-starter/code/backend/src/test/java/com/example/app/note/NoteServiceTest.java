package com.example.app.note;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;
import java.util.stream.LongStream;

import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Limit;
import org.springframework.test.util.ReflectionTestUtils;

import com.example.app.common.NotFoundException;

class NoteServiceTest {

    private final NoteRepository repo = mock(NoteRepository.class);
    private final NoteService service = new NoteService(repo);

    private static Note note(long id) {
        Note n = new Note("t" + id, "");
        ReflectionTestUtils.setField(n, "id", id);
        return n;
    }

    @Test
    void limitIsClamped() {
        assertThat(NoteService.clamp(null)).isEqualTo(20);
        assertThat(NoteService.clamp(0)).isEqualTo(1);
        assertThat(NoteService.clamp(5000)).isEqualTo(100);
    }

    @Test
    void nextCursorIsTheLastIdWhenMoreRowsExist() {
        // limit 2 → the service asks for 3 rows
        when(repo.findAllByOrderByIdDesc(Limit.of(3))).thenReturn(List.of(note(9), note(8), note(7)));
        var page = service.list(null, 2);
        assertThat(page.items()).extracting(NoteDtos.NoteView::id).containsExactly(9L, 8L);
        assertThat(page.nextCursor()).isEqualTo(8L);
    }

    @Test
    void lastPageHasNoCursor() {
        when(repo.findByIdLessThanOrderByIdDesc(8L, Limit.of(21)))
                .thenReturn(LongStream.of(7, 6).mapToObj(NoteServiceTest::note).toList());
        assertThat(service.list(8L, null).nextCursor()).isNull();
    }

    @Test
    void missingNoteIsNotFound() {
        when(repo.findById(any())).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.get(42)).isInstanceOf(NotFoundException.class);
    }
}
