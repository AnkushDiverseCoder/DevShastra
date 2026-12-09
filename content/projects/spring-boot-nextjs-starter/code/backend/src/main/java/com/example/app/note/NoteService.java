package com.example.app.note;

import java.util.List;

import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.app.common.NotFoundException;
import com.example.app.note.NoteDtos.CreateNote;
import com.example.app.note.NoteDtos.NotePage;
import com.example.app.note.NoteDtos.NoteView;

@Service
@Transactional
public class NoteService {

    static final int DEFAULT_LIMIT = 20;
    static final int MAX_LIMIT = 100;

    private final NoteRepository notes;

    public NoteService(NoteRepository notes) {
        this.notes = notes;
    }

    @Transactional(readOnly = true)
    public NotePage list(Long cursor, Integer limit) {
        int size = clamp(limit);
        // Ask for one extra row to know whether there is a next page, without a COUNT query.
        Limit fetch = Limit.of(size + 1);
        List<Note> rows = cursor == null ? notes.findAllByOrderByIdDesc(fetch) : notes.findByIdLessThanOrderByIdDesc(cursor, fetch);
        boolean more = rows.size() > size;
        List<NoteView> items = rows.stream().limit(size).map(NoteView::of).toList();
        Long next = more ? items.get(items.size() - 1).id() : null;
        return new NotePage(items, next);
    }

    @Transactional(readOnly = true)
    public NoteView get(long id) {
        return notes.findById(id).map(NoteView::of).orElseThrow(() -> new NotFoundException("Note " + id + " not found"));
    }

    public NoteView create(CreateNote request) {
        String body = request.body() == null ? "" : request.body().strip();
        return NoteView.of(notes.save(new Note(request.title().strip(), body)));
    }

    public void delete(long id) {
        if (!notes.existsById(id)) {
            throw new NotFoundException("Note " + id + " not found");
        }
        notes.deleteById(id);
    }

    static int clamp(Integer limit) {
        if (limit == null) {
            return DEFAULT_LIMIT;
        }
        return Math.max(1, Math.min(MAX_LIMIT, limit));
    }
}
