package com.example.app.note;

import java.util.List;

import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NoteRepository extends JpaRepository<Note, Long> {

    /** Newest first. Keyset ("cursor") pagination: fast on page 1,000 too, unlike OFFSET. */
    List<Note> findAllByOrderByIdDesc(Limit limit);

    List<Note> findByIdLessThanOrderByIdDesc(long cursor, Limit limit);
}
