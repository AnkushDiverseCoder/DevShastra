import Link from "next/link";

import { listNotes } from "@/lib/api";

import { removeNote } from "./actions";
import { NoteForm } from "./NoteForm";

export default async function Home({ searchParams }: PageProps<"/">) {
  const { cursor } = await searchParams;
  const page = await listNotes(typeof cursor === "string" ? cursor : undefined);

  return (
    <main className="container">
      <h1>Notes</h1>
      <p className="muted">Example feature: replace it with your own. Data comes from the Spring Boot backend.</p>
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
