import Link from "next/link";

import { listNotes } from "@/lib/notes";
import { listQuerySchema } from "@/lib/validation";

import { removeNote } from "./actions";
import { NoteForm } from "./NoteForm";

export default async function Home({ searchParams }: PageProps<"/">) {
  const parsed = listQuerySchema.safeParse({ cursor: (await searchParams).cursor, limit: 10 });
  const cursor = parsed.success ? parsed.data.cursor : undefined;
  const page = await listNotes({ cursor, limit: 10 });

  return (
    <main className="container">
      <h1>Notes</h1>
      <p className="muted">
        Example feature: replace it with your own. The page reads the database directly; other clients use{" "}
        <code>/api/notes</code>.
      </p>
      <NoteForm />
      {page.items.length === 0 ? (
        <p className="muted">No notes yet.</p>
      ) : (
        <ul className="list">
          {page.items.map((n) => (
            <li key={n.id} className="card">
              <div className="row">
                <strong>{n.title}</strong>
                <form action={removeNote}>
                  <input type="hidden" name="id" value={n.id} />
                  <button className="link" aria-label={`Delete ${n.title}`}>
                    Delete
                  </button>
                </form>
              </div>
              {n.body ? <p>{n.body}</p> : null}
              <time className="muted" dateTime={n.createdAt}>
                {new Date(n.createdAt).toLocaleString("en-IN")}
              </time>
            </li>
          ))}
        </ul>
      )}
      <nav className="row">
        {cursor ? <Link href="/">Newest</Link> : <span />}
        {page.nextCursor ? <Link href={`/?cursor=${page.nextCursor}`}>Older notes →</Link> : null}
      </nav>
    </main>
  );
}
