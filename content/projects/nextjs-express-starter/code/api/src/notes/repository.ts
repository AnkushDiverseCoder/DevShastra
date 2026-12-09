import type { Db } from "../db.js";
import type { CreateNote } from "../validation.js";

export type Note = { id: number; title: string; body: string; createdAt: string; updatedAt: string };
export type NotePage = { items: Note[]; nextCursor: number | null };

/** The routes depend on this interface, so tests can pass an in-memory version. */
export interface NotesRepository {
  list(args: { cursor?: number; limit: number }): Promise<NotePage>;
  get(id: number): Promise<Note | null>;
  create(input: CreateNote): Promise<Note>;
  delete(id: number): Promise<boolean>;
  ping(): Promise<void>;
}

type Row = { id: string; title: string; body: string; created_at: Date; updated_at: Date };
const COLUMNS = "id, title, body, created_at, updated_at";
const toNote = (r: Row): Note => ({
  id: Number(r.id),
  title: r.title,
  body: r.body,
  createdAt: r.created_at.toISOString(),
  updatedAt: r.updated_at.toISOString(),
});

export function pgNotesRepository(db: Db): NotesRepository {
  return {
    // Keyset pagination, newest first. One extra row says whether there is a next page.
    async list({ cursor, limit }) {
      const { rows } = cursor
        ? await db.query<Row>(`select ${COLUMNS} from note where id < $1 order by id desc limit $2`, [cursor, limit + 1])
        : await db.query<Row>(`select ${COLUMNS} from note order by id desc limit $1`, [limit + 1]);
      const items = rows.slice(0, limit).map(toNote);
      return { items, nextCursor: rows.length > limit ? items[items.length - 1]!.id : null };
    },
    async get(id) {
      const { rows } = await db.query<Row>(`select ${COLUMNS} from note where id = $1`, [id]);
      return rows[0] ? toNote(rows[0]) : null;
    },
    async create(input) {
      const { rows } = await db.query<Row>(`insert into note (title, body) values ($1, $2) returning ${COLUMNS}`, [input.title, input.body]);
      return toNote(rows[0]!);
    },
    async delete(id) {
      const { rowCount } = await db.query("delete from note where id = $1", [id]);
      return (rowCount ?? 0) > 0;
    },
    async ping() {
      await db.query("select 1");
    },
  };
}
