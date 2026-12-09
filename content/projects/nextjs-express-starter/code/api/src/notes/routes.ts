import { Router } from "express";

import { HttpError, sendProblem } from "../errors.js";
import { createNoteSchema, fieldErrors, idSchema, listQuerySchema } from "../validation.js";
import type { NotesRepository } from "./repository.js";

export function notesRouter(notes: NotesRepository) {
  const router = Router();

  router.get("/", async (req, res) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) return sendProblem(res, 400, "Some query parameters are invalid.", { fields: fieldErrors(parsed.error) });
    res.json(await notes.list(parsed.data));
  });

  router.post("/", async (req, res) => {
    if (!req.is("application/json")) throw new HttpError(415, "Send the body as application/json.");
    const parsed = createNoteSchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, "Some fields are invalid.", { fields: fieldErrors(parsed.error) });
    const note = await notes.create(parsed.data);
    res.status(201).location(`/api/notes/${note.id}`).json(note);
  });

  router.get("/:id", async (req, res) => {
    const id = idSchema.safeParse(req.params.id);
    const note = id.success ? await notes.get(id.data) : null;
    if (!note) throw new HttpError(404, `Note ${req.params.id} not found.`);
    res.json(note);
  });

  router.delete("/:id", async (req, res) => {
    const id = idSchema.safeParse(req.params.id);
    if (!id.success || !(await notes.delete(id.data))) throw new HttpError(404, `Note ${req.params.id} not found.`);
    res.status(204).end();
  });

  return router;
}
