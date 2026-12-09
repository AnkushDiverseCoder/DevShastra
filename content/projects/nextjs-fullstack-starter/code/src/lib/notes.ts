import "server-only";

import { query } from "./db";
import type { CreateNote } from "./validation";

export type Note = { id: number; title: string; body: string; createdAt: string; updatedAt: string };
export type NotePage = { items: Note[]; nextCursor: number | null };

type Row = { id: string; title: string; body: string; created_at: Date; updated_at: Date };

const toNote = (r: Row): Note => ({
  id: Number(r.id),
  title: r.title,
  body: r.body,
  createdAt: r.created_at.toISOString(),
  updatedAt: r.updated_at.toISOString(),
});

const COLUMNS = "id, title, body, created_at, updated_at";

/** Newest first with keyset pagination: one extra row tells whether a next page exists (no COUNT). */
export async function listNotes({ cursor, limit }: { cursor?: number; limit: number }): Promise<NotePage> {
  const { rows } = cursor
    ? await query<Row>(`select ${COLUMNS} from note where id < $1 order by id desc limit $2`, [cursor, limit + 1])
    : await query<Row>(`select ${COLUMNS} from note order by id desc limit $1`, [limit + 1]);
  const items = rows.slice(0, limit).map(toNote);
  return { items, nextCursor: rows.length > limit ? items[items.length - 1].id : null };
}

export async function getNote(id: number): Promise<Note | null> {
  const { rows } = await query<Row>(`select ${COLUMNS} from note where id = $1`, [id]);
  return rows[0] ? toNote(rows[0]) : null;
}

export async function createNote(input: CreateNote): Promise<Note> {
  const { rows } = await query<Row>(`insert into note (title, body) values ($1, $2) returning ${COLUMNS}`, [input.title, input.body]);
  return toNote(rows[0]);
}

export async function deleteNote(id: number): Promise<boolean> {
  const { rowCount } = await query("delete from note where id = $1", [id]);
  return (rowCount ?? 0) > 0;
}

export async function ping() {
  await query("select 1");
}
