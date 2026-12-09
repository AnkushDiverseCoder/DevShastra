package com.example.app.note;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.example.app.common.NotFoundException;
import com.example.app.note.NoteDtos.NoteView;

@WebMvcTest(NoteController.class)
class NoteControllerTest {

    @Autowired
    MockMvc mvc;

    @MockitoBean
    NoteService service;

    @Test
    void createReturns201WithLocation() throws Exception {
        when(service.create(any())).thenReturn(new NoteView(7, "Hello", "", Instant.now(), Instant.now()));
        mvc.perform(post("/api/notes").contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"Hello\"}"))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "/api/notes/7"))
                .andExpect(header().exists("X-Request-Id"))
                .andExpect(jsonPath("$.id").value(7));
    }

    @Test
    void invalidBodyListsTheFields() throws Exception {
        mvc.perform(post("/api/notes").contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"  \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fields.title").exists());
    }

    @Test
    void missingNoteIsProblemJson() throws Exception {
        when(service.get(anyLong())).thenThrow(new NotFoundException("Note 5 not found"));
        mvc.perform(get("/api/notes/5"))
                .andExpect(status().isNotFound())
                .andExpect(header().string("Content-Type", "application/problem+json"))
                .andExpect(jsonPath("$.detail").value("Note 5 not found"));
    }
}
