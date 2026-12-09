package com.example.app.note;

import java.net.URI;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.example.app.note.NoteDtos.CreateNote;
import com.example.app.note.NoteDtos.NotePage;
import com.example.app.note.NoteDtos.NoteView;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/notes")
public class NoteController {

    private final NoteService service;

    public NoteController(NoteService service) {
        this.service = service;
    }

    @GetMapping
    NotePage list(@RequestParam(required = false) Long cursor, @RequestParam(required = false) Integer limit) {
        return service.list(cursor, limit);
    }

    @GetMapping("/{id}")
    NoteView get(@PathVariable long id) {
        return service.get(id);
    }

    @PostMapping
    ResponseEntity<NoteView> create(@Valid @RequestBody CreateNote request) {
        NoteView created = service.create(request);
        return ResponseEntity.created(URI.create("/api/notes/" + created.id())).body(created);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable long id) {
        service.delete(id);
    }
}
