import type { Note, NotesRepository } from "../src/notes/repository.js";

/** In-memory repository for fast tests of the HTTP layer. */
export function memoryNotes(): NotesRepository & { failNext?: boolean } {
  const notes: Note[] = [];
  let seq = 0;
  const repo: NotesRepository & { failNext?: boolean } = {
    async list({ cursor, limit }) {
      if (repo.failNext) throw new Error("db exploded: secret detail");
      const all = notes.filter((n) => cursor === undefined || n.id < cursor).sort((a, b) => b.id - a.id);
      const items = all.slice(0, limit);
      return { items, nextCursor: all.length > limit ? items[items.length - 1]!.id : null };
    },
    async get(id) {
      return notes.find((n) => n.id === id) ?? null;
    },
    async create({ title, body }) {
      const now = new Date().toISOString();
      const note = { id: ++seq, title, body, createdAt: now, updatedAt: now };
      notes.push(note);
      return note;
    },
    async delete(id) {
      const i = notes.findIndex((n) => n.id === id);
      if (i < 0) return false;
      notes.splice(i, 1);
      return true;
    },
    async ping() {},
  };
  return repo;
}
